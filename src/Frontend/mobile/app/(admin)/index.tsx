import React, { useCallback, useEffect, useState } from 'react'
import {
  Image,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View
} from 'react-native'
import {
  CheckCircle2,
  XCircle,
  CreditCard,
  Calendar,
  Eye,
  X,
  TrendingUp,
  Users,
  AlertCircle,
  ShieldCheck
} from 'lucide-react-native'
import {
  AreaReservationDto,
  billingService,
  commonAreaService,
  condominiumService,
  dashboardService,
  DashboardStatsDto,
  PaymentDto,
  PERMISSIONS,
  residentService,
  ReservationListDto,
  reservationService,
  ReservationStatus,
  toDisplayableApiError
} from '@novaresidence/shared'
import { useAuthStore } from '../../src/stores/authStore'
import {
  ActionCard,
  BigButton,
  BottomSheet,
  CardSkeletonList,
  CondominiumHeaderBar,
  EmptyState,
  StatusBadge
} from '../../src/components/ui'
import { resolveMediaUrl } from '../../src/config/env'
import { radius, spacing, useThemeColors, type AppColors } from '../../src/theme/tokens'
import { haptics } from '../../src/lib/haptics'

export default function AdminApprovalsScreen() {
  const colors = useThemeColors()
  const styles = React.useMemo(() => createStyles(colors), [colors])

  const {
    user,
    activeCondominiumId,
    setActiveCondominiumId,
    hasPermission,
    apiBaseUrl,
    getActiveBuildingScope
  } = useAuthStore()

  const isSubAdmin = user?.role === 'subadmin'
  const buildingScope = getActiveBuildingScope()
  const canVerifyPayments =
    hasPermission(PERMISSIONS.BILLING_RECORD_PAYMENTS) ||
    hasPermission(PERMISSIONS.BILLING_VIEW)
  const canApproveCommonAreas =
    hasPermission(PERMISSIONS.COMMON_AREAS_MANAGE) ||
    hasPermission(PERMISSIONS.RESERVATIONS_MANAGE)
  const canManageAmenityReservations = hasPermission(PERMISSIONS.RESERVATIONS_MANAGE)

  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [condominiumId, setCondominiumId] = useState(activeCondominiumId || '')

  const [stats, setStats] = useState<DashboardStatsDto | null>(null)
  const [pendingPayments, setPendingPayments] = useState<PaymentDto[]>([])
  const [pendingAreaReservations, setPendingAreaReservations] = useState<AreaReservationDto[]>([])
  const [pendingAmenityReservations, setPendingAmenityReservations] = useState<
    ReservationListDto[]
  >([])

  const [busyId, setBusyId] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<{
    message: string
    tone: 'success' | 'danger'
  } | null>(null)

  // Zoom proof modal
  const [zoomProofPayment, setZoomProofPayment] = useState<PaymentDto | null>(null)

  // Reject / Refund sheet
  const [rejectTarget, setRejectTarget] = useState<{
    kind: 'payment' | 'amenity'
    id: string
    title: string
  } | null>(null)
  const [rejectReason, setRejectReason] = useState('')
  const [rejectBusy, setRejectBusy] = useState(false)

  const showToast = (message: string, tone: 'success' | 'danger' = 'success') => {
    setFeedback({ message, tone })
    setTimeout(() => setFeedback(null), 3500)
  }

  const loadApprovals = useCallback(async () => {
    if (!user?.id) {
      setLoading(false)
      return
    }
    try {
      let condoId = activeCondominiumId || user.condominiumId || ''
      if (!condoId) {
        const condos = await condominiumService.getAllCondominiums(user.id).catch(() => [])
        if (condos[0]) {
          condoId = condos[0].id
          await setActiveCondominiumId(condoId)
        }
      }
      setCondominiumId(condoId)
      if (!condoId) {
        setLoading(false)
        return
      }

      const scopeBuildingId = getActiveBuildingScope().buildingId
      const scopedResidents = scopeBuildingId
        ? (await residentService.getResidentsByCondominium(condoId).catch(() => [])).filter(
            (r) => r.buildingId === scopeBuildingId
          )
        : null
      const scopedUnitNumbers = scopedResidents
        ? new Set(
            scopedResidents
              .map((r) => (r.unitNumber || '').toLowerCase())
              .filter(Boolean)
          )
        : null
      const scopedUnitIds = scopedResidents
        ? new Set(scopedResidents.map((r) => r.unitId).filter(Boolean))
        : null

      const [statsRes, paymentsRes, areaRes, amenityRes] = await Promise.all([
        dashboardService.getStats(condoId).catch(() => null),
        canVerifyPayments ? billingService.getPendingPayments(condoId).catch(() => []) : [],
        commonAreaService
          .getReservations(condoId)
          .then((list) =>
            list.filter((r) => {
              if (r.status !== 0) return false
              if (!scopedUnitIds) return true
              return scopedUnitIds.has(r.unitId)
            })
          )
          .catch(() => []),
        reservationService
          .getByCondominium(condoId)
          .then((list) =>
            list.filter((r) => {
              if (r.status !== ReservationStatus.Pending) return false
              if (!scopedUnitNumbers) return true
              return scopedUnitNumbers.has((r.unitNumber || '').toLowerCase())
            })
          )
          .catch(() => [])
      ])

      setStats(statsRes)
      setPendingPayments(
        scopedUnitNumbers
          ? paymentsRes.filter((p) =>
              scopedUnitNumbers.has((p.unitNumber || '').toLowerCase())
            )
          : paymentsRes
      )
      setPendingAreaReservations(areaRes)
      setPendingAmenityReservations(amenityRes)
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [
    user?.id,
    user?.condominiumId,
    activeCondominiumId,
    canVerifyPayments,
    setActiveCondominiumId,
    getActiveBuildingScope
  ])

  useEffect(() => {
    loadApprovals()
  }, [loadApprovals])

  const handleVerifyPayment = async (payment: PaymentDto) => {
    if (!user?.id) return
    setBusyId(payment.id)
    try {
      await billingService.verifyPayment(payment.id, { verifiedById: user.id })
      await haptics.success()
      setZoomProofPayment(null)
      showToast(`Pago verificado ($${payment.amount.toFixed(2)})`, 'success')
      await loadApprovals()
    } catch (err) {
      await haptics.error()
      showToast(toDisplayableApiError(err, 'No se pudo verificar el pago').message, 'danger')
    } finally {
      setBusyId(null)
    }
  }

  const handleApproveAreaReservation = async (res: AreaReservationDto) => {
    setBusyId(res.id)
    try {
      await commonAreaService.approveReservation(res.id)
      await haptics.success()
      showToast(`Reservación aprobada: ${res.areaName}`, 'success')
      await loadApprovals()
    } catch (err) {
      await haptics.error()
      showToast(
        toDisplayableApiError(err, 'No se pudo aprobar la reservación').message,
        'danger'
      )
    } finally {
      setBusyId(null)
    }
  }

  const handleApproveAmenityReservation = async (res: ReservationListDto) => {
    if (!user?.id) return
    setBusyId(res.id)
    try {
      await reservationService.approve(res.id, user.id)
      await haptics.success()
      showToast(`Amenidad aprobada: ${res.amenityName}`, 'success')
      await loadApprovals()
    } catch (err) {
      await haptics.error()
      showToast(toDisplayableApiError(err, 'No se pudo aprobar').message, 'danger')
    } finally {
      setBusyId(null)
    }
  }

  const handleConfirmReject = async () => {
    if (!rejectTarget || !user?.id || !rejectReason.trim()) return
    setRejectBusy(true)
    try {
      if (rejectTarget.kind === 'payment') {
        await billingService.refundPayment(rejectTarget.id, {
          reason: rejectReason.trim(),
          refundedById: user.id
        })
        showToast('Pago rechazado / reembolsado', 'success')
      } else {
        await reservationService.reject(rejectTarget.id, user.id, rejectReason.trim())
        showToast('Reservación rechazada', 'success')
      }
      await haptics.warning()
      setRejectTarget(null)
      setRejectReason('')
      await loadApprovals()
    } catch (err) {
      await haptics.error()
      showToast(toDisplayableApiError(err, 'No se pudo rechazar').message, 'danger')
    } finally {
      setRejectBusy(false)
    }
  }

  const totalPendingApprovals =
    pendingPayments.length +
    pendingAreaReservations.length +
    (canManageAmenityReservations ? pendingAmenityReservations.length : 0)

  return (
    <View style={styles.root}>
      <CondominiumHeaderBar
        title="Por Aprobar Hoy"
        subtitle={
          buildingScope.buildingName
            ? `${isSubAdmin ? 'SubAdmin' : 'Admin'} · ${buildingScope.buildingName} · ${totalPendingApprovals} pendiente(s)`
            : isSubAdmin
              ? `SubAdmin de Bolsillo · ${totalPendingApprovals} pendiente(s)`
              : `Admin de Bolsillo · ${totalPendingApprovals} pendiente(s)`
        }
      />

      {feedback ? (
        <View
          style={[
            styles.banner,
            feedback.tone === 'danger' ? styles.bannerDanger : styles.bannerSuccess
          ]}
        >
          <CheckCircle2 size={18} color="#ffffff" />
          <Text style={styles.bannerText}>{feedback.message}</Text>
        </View>
      ) : null}

      <ScrollView
        style={styles.fill} contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true)
              loadApprovals()
            }}
          />
        }
        showsVerticalScrollIndicator={false}
      >
        {/* PULSO EJECUTIVO DEL CONDOMINIO */}
        {stats ? (
          <View style={styles.kpiGrid}>
            <View style={styles.kpiTile}>
              <TrendingUp size={18} color={colors.success.solid} />
              <Text style={styles.kpiValue}>
                {(stats.collectionRatePercentage ?? 0).toFixed(0)}%
              </Text>
              <Text style={styles.kpiLabel}>Cobranza</Text>
            </View>
            <View style={styles.kpiTile}>
              <Users size={18} color={colors.brand[600]} />
              <Text style={styles.kpiValue}>
                {stats.occupiedUnits}/{stats.totalUnits}
              </Text>
              <Text style={styles.kpiLabel}>Ocupación</Text>
            </View>
            <View style={styles.kpiTile}>
              <AlertCircle size={18} color={colors.warning.solid} />
              <Text style={styles.kpiValue}>{stats.openIncidents}</Text>
              <Text style={styles.kpiLabel}>Fallas Abiertas</Text>
            </View>
          </View>
        ) : null}

        {loading ? (
          <CardSkeletonList count={3} />
        ) : totalPendingApprovals === 0 ? (
          <EmptyState
            icon={<ShieldCheck size={36} color={colors.success.solid} />}
            title="Todo destrabado por hoy"
            description="No tienes comprobantes de pago ni solicitudes de áreas comunes pendientes de aprobación."
          />
        ) : (
          <>
            {/* 1. VERIFICAR PAGOS EN 1 TOQUE (CON ZOOM DE COMPROBANTE) */}
            {canVerifyPayments && pendingPayments.length > 0 ? (
              <View style={styles.sectionBlock}>
                <View style={styles.sectionHeaderRow}>
                  <Text style={styles.sectionTitle}>
                    Pagos por Verificar ({pendingPayments.length})
                  </Text>
                  <StatusBadge label="1 Toque" tone="warning" size="sm" />
                </View>

                {pendingPayments.map((payment) => {
                  const proofUri = resolveMediaUrl(payment.proofImageUrl, apiBaseUrl)
                  return (
                    <ActionCard
                      key={payment.id}
                      testID={`pending-payment-card-${payment.id}`}
                      title={`${payment.chargeConcept || 'Pago de cuota'} · Depto ${
                        payment.unitNumber || '-'
                      }`}
                      subtitle={`${payment.paymentMethodName}${
                        payment.referenceNumber ? ` · Ref: ${payment.referenceNumber}` : ''
                      }`}
                      meta={new Date(payment.paymentDate).toLocaleDateString('es-MX', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric'
                      })}
                      amountOrDate={`$${payment.amount.toFixed(2)}`}
                      badgeLabel="Por verificar"
                      badgeTone="warning"
                      icon={<CreditCard size={22} color={colors.brand[600]} />}
                    >
                      {proofUri ? (
                        <Pressable
                          testID={`zoom-proof-${payment.id}`}
                          onPress={() => setZoomProofPayment(payment)}
                          style={styles.proofThumbWrap}
                        >
                          <Image source={{ uri: proofUri }} style={styles.proofThumb} />
                          <View style={styles.proofZoomOverlay}>
                            <Eye size={16} color="#ffffff" />
                            <Text style={styles.proofZoomText}>
                              Toca para ver comprobante en Zoom
                            </Text>
                          </View>
                        </Pressable>
                      ) : null}

                      <View style={styles.actionRow}>
                        <View style={{ flex: 1 }}>
                          <BigButton
                            label="Rechazar"
                            variant="danger"
                            onPress={() => {
                              setRejectTarget({
                                kind: 'payment',
                                id: payment.id,
                                title: `${payment.chargeConcept || 'Pago'} ($${payment.amount.toFixed(2)})`
                              })
                              setRejectReason('')
                            }}
                          />
                        </View>
                        <View style={{ flex: 1.4 }}>
                          <BigButton
                            testID={`approve-payment-${payment.id}`}
                            label="Aprobar Pago"
                            variant="success"
                            loading={busyId === payment.id}
                            icon={<CheckCircle2 size={18} color="#ffffff" />}
                            onPress={() => handleVerifyPayment(payment)}
                          />
                        </View>
                      </View>
                    </ActionCard>
                  )
                })}
              </View>
            ) : null}

            {/* 2. RESERVACIONES DE ÁREAS COMUNES POR APROBAR */}
            {canApproveCommonAreas && pendingAreaReservations.length > 0 ? (
              <View style={styles.sectionBlock}>
                <Text style={styles.sectionTitle}>
                  Áreas Comunes por Aprobar ({pendingAreaReservations.length})
                </Text>

                {pendingAreaReservations.map((res) => (
                  <ActionCard
                    key={res.id}
                    testID={`pending-area-res-${res.id}`}
                    title={res.areaName}
                    subtitle={res.purpose || 'Solicitud de área común'}
                    meta={`Fecha: ${new Date(res.reservationDate).toLocaleDateString(
                      'es-MX'
                    )} · ${res.startTime} - ${res.endTime}`}
                    badgeLabel="Pendiente"
                    badgeTone="warning"
                    icon={<Calendar size={22} color={colors.brand[600]} />}
                    actionLabel="Aprobar Reservación"
                    actionVariant="success"
                    actionLoading={busyId === res.id}
                    onActionPress={() => handleApproveAreaReservation(res)}
                  />
                ))}
              </View>
            ) : null}

            {/* 3. RESERVACIONES DE AMENIDADES (SOLO SI TIENE PERMISO RESERVATIONS_MANAGE) */}
            {canManageAmenityReservations && pendingAmenityReservations.length > 0 ? (
              <View style={styles.sectionBlock}>
                <Text style={styles.sectionTitle}>
                  Amenidades por Aprobar ({pendingAmenityReservations.length})
                </Text>

                {pendingAmenityReservations.map((res) => (
                  <ActionCard
                    key={res.id}
                    title={`${res.amenityName} · Depto ${res.unitNumber}`}
                    subtitle={`Solicita: ${res.residentName} (${res.numberOfGuests} inv.)`}
                    meta={`${new Date(res.reservationDate).toLocaleDateString('es-MX')} · ${
                      res.startTime
                    } - ${res.endTime}`}
                    badgeLabel="Pendiente"
                    badgeTone="warning"
                    icon={<Calendar size={22} color={colors.brand[600]} />}
                    actionLabel="Aprobar"
                    actionVariant="success"
                    actionLoading={busyId === res.id}
                    onActionPress={() => handleApproveAmenityReservation(res)}
                    secondaryActionLabel="Rechazar"
                    onSecondaryActionPress={() => {
                      setRejectTarget({
                        kind: 'amenity',
                        id: res.id,
                        title: `${res.amenityName} (${res.residentName})`
                      })
                      setRejectReason('')
                    }}
                  />
                ))}
              </View>
            ) : null}
          </>
        )}
      </ScrollView>

      {/* MODAL DE ZOOM DEL COMPROBANTE DE PAGO */}
      <Modal
        visible={!!zoomProofPayment}
        transparent
        animationType="fade"
        onRequestClose={() => setZoomProofPayment(null)}
      >
        <View style={styles.zoomOverlay}>
          <View style={styles.zoomHeader}>
            <View style={{ flex: 1 }}>
              <Text style={styles.zoomTitle}>
                Comprobante · Depto {zoomProofPayment?.unitNumber || '-'}
              </Text>
              <Text style={styles.zoomSub}>
                ${zoomProofPayment?.amount.toFixed(2)} MXN ·{' '}
                {zoomProofPayment?.paymentMethodName}
              </Text>
            </View>
            <Pressable
              onPress={() => setZoomProofPayment(null)}
              style={styles.zoomCloseBtn}
            >
              <X size={22} color="#ffffff" />
            </Pressable>
          </View>

          <ScrollView
            maximumZoomScale={3}
            minimumZoomScale={1}
            contentContainerStyle={styles.zoomImageWrap}
          >
            {zoomProofPayment?.proofImageUrl ? (
              <Image
                source={{
                  uri:
                    resolveMediaUrl(zoomProofPayment.proofImageUrl, apiBaseUrl) || undefined
                }}
                style={styles.zoomFullImage}
                resizeMode="contain"
              />
            ) : null}
          </ScrollView>

          {zoomProofPayment ? (
            <View style={styles.zoomFooter}>
              <BigButton
                label="Aprobar este Pago Ahora"
                variant="success"
                tactical
                loading={busyId === zoomProofPayment.id}
                icon={<CheckCircle2 size={22} color="#ffffff" />}
                onPress={() => handleVerifyPayment(zoomProofPayment)}
              />
            </View>
          ) : null}
        </View>
      </Modal>

      {/* SHEET: MOTIVO DE RECHAZO */}
      <BottomSheet
        visible={!!rejectTarget}
        title="Motivo de rechazo"
        subtitle={rejectTarget?.title || ''}
        onClose={() => setRejectTarget(null)}
      >
        <Text style={styles.label}>Indica brevemente el motivo para el residente *</Text>
        <TextInput
          value={rejectReason}
          onChangeText={setRejectReason}
          placeholder="Ej. Comprobante ilegible o monto no coincide"
          placeholderTextColor={colors.text.muted}
          multiline
          style={styles.input}
        />
        <BigButton
          label="Confirmar Rechazo"
          variant="danger"
          loading={rejectBusy}
          icon={<XCircle size={20} color="#ffffff" />}
          onPress={handleConfirmReject}
        />
      </BottomSheet>
    </View>
  )
}

function createStyles(colors: AppColors) {
  return StyleSheet.create({
    fill: { flex: 1, width: '100%' },
  root: { flex: 1, width: '100%', backgroundColor: colors.surface.background },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md
  },
  bannerSuccess: { backgroundColor: colors.success.solid },
  bannerDanger: { backgroundColor: colors.danger.solid },
  bannerText: { color: '#ffffff', fontSize: 14, fontWeight: '800', flex: 1 },
  content: { padding: spacing.xl, paddingBottom: 120, gap: spacing.lg },
  kpiGrid: {
    flexDirection: 'row',
    gap: spacing.sm
  },
  kpiTile: {
    flex: 1,
    backgroundColor: colors.surface.card,
    borderRadius: radius.lg,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.surface.border,
    alignItems: 'center',
    gap: 3
  },
  kpiValue: {
    fontSize: 18,
    fontWeight: '900',
    color: colors.text.primary
  },
  kpiLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.text.secondary
  },
  sectionBlock: {
    gap: spacing.md
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center'
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '900',
    color: colors.text.primary
  },
  proofThumbWrap: {
    borderRadius: radius.lg,
    overflow: 'hidden',
    height: 150,
    backgroundColor: colors.surface.elevated,
    position: 'relative'
  },
  proofThumb: {
    width: '100%',
    height: '100%'
  },
  proofZoomOverlay: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(15, 23, 42, 0.72)',
    paddingVertical: 8,
    paddingHorizontal: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6
  },
  proofZoomText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '700'
  },
  actionRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.xs
  },
  zoomOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.95)',
    justifyContent: 'space-between',
    padding: spacing.xl
  },
  zoomHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: spacing.lg
  },
  zoomTitle: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: '800'
  },
  zoomSub: {
    color: '#94a3b8',
    fontSize: 13,
    fontWeight: '600'
  },
  zoomCloseBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center'
  },
  zoomImageWrap: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center'
  },
  zoomFullImage: {
    width: '100%',
    height: 460
  },
  zoomFooter: {
    paddingBottom: spacing.md
  },
  label: {
    fontSize: 14,
    fontWeight: '800',
    color: colors.text.primary
  },
  input: {
    backgroundColor: colors.surface.background,
    borderWidth: 1.5,
    borderColor: colors.surface.border,
    borderRadius: radius.lg,
    padding: spacing.md,
    minHeight: 84,
    fontSize: 15,
    color: colors.text.primary,
    textAlignVertical: 'top'
  }
})
}
