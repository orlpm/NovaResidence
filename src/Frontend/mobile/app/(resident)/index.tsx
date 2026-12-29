import React, { useCallback, useEffect, useState } from 'react'
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View
} from 'react-native'
import { useRouter } from 'expo-router'
import {
  QrCode,
  Wrench,
  Calendar,
  Package,
  CheckCircle2,
  AlertTriangle,
  Upload,
  Bell,
  Car
} from 'lucide-react-native'
import {
  billingService,
  ChargeListDto,
  communicationsService,
  AnnouncementDto,
  incidentService,
  IncidentListDto,
  IncidentStatus,
  packageService,
  PackageDto,
  residentService,
  visitService,
  VisitListDto,
  VisitStatus
} from '@novaresidence/shared'
import { useAuthStore } from '../../src/stores/authStore'
import {
  ActionCard,
  BigButton,
  CardSkeletonList,
  CondominiumHeaderBar,
  EmptyState,
  StatusBadge
} from '../../src/components/ui'
import { BoardingPassSheet } from '../../src/components/resident/BoardingPassSheet'
import { radius, spacing, useThemeColors, type AppColors } from '../../src/theme/tokens'
import { haptics } from '../../src/lib/haptics'
import { chargesVisibleToResident, residentPaysMaintenance } from '../../src/lib/residentCharges'

export default function ResidentHomeScreen() {
  const colors = useThemeColors()
  const styles = React.useMemo(() => createStyles(colors), [colors])

  const router = useRouter()
  const { user, residentInfo, condominiums, activeCondominiumId, refreshContext } = useAuthStore()

  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [unitNumber, setUnitNumber] = useState(residentInfo?.unitNumber || '')
  const [buildingName, setBuildingName] = useState(residentInfo?.buildingName || '')
  const [balance, setBalance] = useState(0)
  const [overdueAmount, setOverdueAmount] = useState(0)
  const [charges, setCharges] = useState<ChargeListDto[]>([])
  const [visits, setVisits] = useState<VisitListDto[]>([])
  const [packages, setPackages] = useState<PackageDto[]>([])
  const [incidents, setIncidents] = useState<IncidentListDto[]>([])
  const [announcements, setAnnouncements] = useState<AnnouncementDto[]>([])
  const [selectedPassVisit, setSelectedPassVisit] = useState<VisitListDto | null>(null)

  const activeCondoName =
    condominiums.find((c) => c.id === activeCondominiumId)?.name ||
    'Residencial Pedregal Demo'

  const loadData = useCallback(async () => {
    if (!user?.id) {
      setLoading(false)
      return
    }

    try {
      const resident = residentInfo || (await residentService.getResidentInfo(user.id))
      if (!resident?.unitId) {
        await refreshContext()
      }

      const resolvedResident = resident || useAuthStore.getState().residentInfo
      if (!resolvedResident?.unitId) {
        setLoading(false)
        return
      }

      setUnitNumber(resolvedResident.unitNumber || '')
      setBuildingName(resolvedResident.buildingName || '')

      const condoId =
        resolvedResident.condominiumId || activeCondominiumId || user.condominiumId || ''

      const [balanceRes, unitChargesRes, myVisitsRes, unitPackagesRes, myIncidentsRes, annRes] =
        await Promise.all([
          billingService.getUnitBalance(resolvedResident.unitId).catch(() => null),
          billingService.getUnitCharges(resolvedResident.unitId).catch(() => []),
          visitService.getMyVisits(user.id).catch(() => []),
          packageService.getByUnit(resolvedResident.unitId).catch(() => []),
          incidentService.getMyIncidents(user.id).catch(() => []),
          condoId
            ? communicationsService
                .getAnnouncements(condoId, { isPublished: true, pageSize: 3 })
                .then((r) => r.items || [])
                .catch(() => [])
            : Promise.resolve([])
        ])

      const visibleCharges = chargesVisibleToResident(unitChargesRes, resolvedResident)
      const paysMaintenance = residentPaysMaintenance(resolvedResident)
      const computedBalance = paysMaintenance
        ? (balanceRes?.balance ??
          (balanceRes as any)?.Balance ??
          visibleCharges.reduce((acc, c) => acc + (c.balance || 0), 0))
        : visibleCharges.reduce((acc, c) => acc + (c.balance || 0), 0)

      const overdueCount =
        (balanceRes as any)?.OverdueCharges ?? balanceRes?.overdueAmount ?? 0
      const computedOverdue = paysMaintenance
        ? overdueCount > 0
          ? computedBalance
          : visibleCharges
              .filter((c) => c.isOverdue)
              .reduce((acc, c) => acc + (c.balance || 0), 0)
        : visibleCharges
            .filter((c) => c.isOverdue)
            .reduce((acc, c) => acc + (c.balance || 0), 0)

      setBalance(computedBalance)
      setOverdueAmount(computedOverdue)
      setCharges(visibleCharges)
      setVisits(myVisitsRes)
      setPackages(unitPackagesRes)
      setIncidents(myIncidentsRes)
      setAnnouncements(annRes)
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [user?.id, residentInfo, activeCondominiumId, refreshContext])

  useEffect(() => {
    loadData()
  }, [loadData])

  const onRefresh = () => {
    setRefreshing(true)
    loadData()
  }

  const unitLabel = unitNumber ? `Depto ${unitNumber}` : 'Mi Unidad'
  const greetingName = user?.firstName || 'Residente'

  const activeVisits = visits.filter((v) =>
    [VisitStatus.Pending, VisitStatus.Approved, VisitStatus.CheckedIn].includes(v.status)
  )

  const openIncidents = incidents.filter(
    (i) => i.status !== IncidentStatus.Resolved && i.status !== IncidentStatus.Closed
  )

  const hasBalance = balance > 0
  const unverifiedCount = charges.filter((c) => c.hasUnverifiedPayments).length

  return (
    <View style={styles.root}>
      <CondominiumHeaderBar
        title={`Hola ${greetingName} · ${unitLabel}`}
        subtitle={buildingName ? `${buildingName} · Mi Hogar Hoy` : 'Mi Hogar Hoy'}
      />

      <ScrollView
        style={styles.fill} contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        showsVerticalScrollIndicator={false}
      >
        {loading ? (
          <CardSkeletonList count={3} />
        ) : (
          <>
            {/* HERO CARD — Estado de Cuenta */}
            <View
              testID="resident-hero-account-card"
              style={[
                styles.heroCard,
                hasBalance ? styles.heroCardPending : styles.heroCardClear
              ]}
            >
              <View style={styles.heroTopRow}>
                <View style={styles.heroIconWrap}>
                  {hasBalance ? (
                    <AlertTriangle size={24} color="#ffffff" />
                  ) : (
                    <CheckCircle2 size={24} color="#ffffff" />
                  )}
                </View>
                <StatusBadge
                  label={
                    unverifiedCount > 0
                      ? 'Comprobante en revisión'
                      : overdueAmount > 0
                        ? 'Saldo vencido'
                        : hasBalance
                          ? 'Saldo pendiente'
                          : 'Al corriente'
                  }
                  tone={hasBalance ? (overdueAmount > 0 ? 'danger' : 'warning') : 'success'}
                />
              </View>

              <Text style={styles.heroCaption}>ESTADO DE CUENTA · {unitLabel.toUpperCase()}</Text>
              <Text style={styles.heroAmount}>
                $
                {balance.toLocaleString('es-MX', {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2
                })}
              </Text>
              <Text style={styles.heroSubtext}>
                {hasBalance
                  ? `Tienes ${charges.filter((c) => c.balance > 0).length} cargo(s) pendiente(s) por cubrir.`
                  : 'Todo en orden, no tienes pagos pendientes en tu unidad.'}
              </Text>

              <View style={styles.heroCtaWrap}>
                <BigButton
                  testID="hero-account-cta-button"
                  label={hasBalance ? 'Subir comprobante' : 'Ver mis recibos REC'}
                  variant={hasBalance ? 'primary' : 'secondary'}
                  icon={
                    hasBalance ? <Upload size={18} color="#ffffff" /> : undefined
                  }
                  onPress={() => router.push('/(resident)/payments')}
                />
              </View>
            </View>

            {/* 4 ACCIONES RÁPIDAS (GRID 2x2) */}
            <Text style={styles.sectionTitle}>Acciones Rápidas</Text>
            <View style={styles.quickGrid}>
              <Pressable
                testID="quick-action-new-visit"
                onPress={() => {
                  haptics.light()
                  router.push({ pathname: '/(resident)/visits', params: { openNew: '1' } })
                }}
                style={styles.quickTile}
              >
                <View style={[styles.quickIconCircle, { backgroundColor: '#e0f2fe' }]}>
                  <QrCode size={26} color={colors.brand[600]} />
                </View>
                <Text style={styles.quickTileTitle}>Nueva Visita QR</Text>
                <Text style={styles.quickTileSub}>Pase en 30 seg</Text>
              </Pressable>

              <Pressable
                testID="quick-action-report-incident"
                onPress={() => {
                  haptics.light()
                  router.push({
                    pathname: '/(resident)/community',
                    params: { section: 'incidents', openNew: '1' }
                  })
                }}
                style={styles.quickTile}
              >
                <View style={[styles.quickIconCircle, { backgroundColor: '#fef3c7' }]}>
                  <Wrench size={26} color={colors.warning.solid} />
                </View>
                <Text style={styles.quickTileTitle}>Reportar Falla</Text>
                <Text style={styles.quickTileSub}>
                  {openIncidents.length > 0
                    ? `${openIncidents.length} en curso`
                    : 'Foto + categoría'}
                </Text>
              </Pressable>

              <Pressable
                testID="quick-action-reserve-area"
                onPress={() => {
                  haptics.light()
                  router.push({
                    pathname: '/(resident)/community',
                    params: { section: 'areas' }
                  })
                }}
                style={styles.quickTile}
              >
                <View style={[styles.quickIconCircle, { backgroundColor: '#dcfce7' }]}>
                  <Calendar size={26} color={colors.success.solid} />
                </View>
                <Text style={styles.quickTileTitle}>Reservar Área</Text>
                <Text style={styles.quickTileSub}>Jardín, salón, terraza</Text>
              </Pressable>

              <Pressable
                testID="quick-action-my-packages"
                onPress={() => {
                  haptics.light()
                  router.push({
                    pathname: '/(resident)/community',
                    params: { section: 'packages' }
                  })
                }}
                style={styles.quickTile}
              >
                <View style={[styles.quickIconCircle, { backgroundColor: '#f3e8ff' }]}>
                  <Package size={26} color="#9333ea" />
                </View>
                <Text style={styles.quickTileTitle}>Mis Paquetes</Text>
                <Text style={styles.quickTileSub}>
                  {packages.length > 0
                    ? `${packages.length} en caseta`
                    : 'Sin paquetes hoy'}
                </Text>
              </Pressable>
            </View>

            {/* PASES QR ACTIVOS HOY */}
            {activeVisits.length > 0 ? (
              <View style={styles.sectionBlock}>
                <Text style={styles.sectionTitle}>Tus Pases QR Activos</Text>
                {activeVisits.slice(0, 3).map((visit) => (
                  <ActionCard
                    key={visit.id}
                    title={visit.visitorName}
                    subtitle={`${visit.typeName}${visit.vehiclePlate ? ` · Placa ${visit.vehiclePlate}` : ' · A pie'}`}
                    meta={`Llegada: ${new Date(visit.expectedArrival).toLocaleString('es-MX', {
                      day: 'numeric',
                      month: 'short',
                      hour: '2-digit',
                      minute: '2-digit'
                    })}`}
                    badgeLabel={visit.statusName}
                    badgeTone={
                      visit.status === VisitStatus.CheckedIn
                        ? 'info'
                        : visit.status === VisitStatus.Approved
                          ? 'success'
                          : 'warning'
                    }
                    icon={<QrCode size={22} color={colors.brand[600]} />}
                    actionLabel="Abrir Pase QR (Boarding Pass)"
                    onActionPress={() => setSelectedPassVisit(visit)}
                  />
                ))}
              </View>
            ) : null}

            {/* AVISOS RECIENTES DEL CONDOMINIO */}
            <View style={styles.sectionBlock}>
              <View style={styles.sectionHeaderRow}>
                <Text style={styles.sectionTitle}>Avisos de tu Comunidad</Text>
                <Pressable
                  onPress={() =>
                    router.push({
                      pathname: '/(resident)/community',
                      params: { section: 'announcements' }
                    })
                  }
                >
                  <Text style={styles.seeAllLink}>Ver todos</Text>
                </Pressable>
              </View>

              {announcements.length === 0 ? (
                <EmptyState
                  icon={<Bell size={28} color={colors.brand[600]} />}
                  title="Sin avisos nuevos"
                  description="Aquí aparecerán los comunicados oficiales publicados por la administración."
                />
              ) : (
                announcements.map((ann) => (
                  <ActionCard
                    key={ann.id}
                    title={ann.title}
                    subtitle={ann.content}
                    meta={new Date(ann.createdAt).toLocaleDateString('es-MX', {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric'
                    })}
                    badgeLabel={ann.priorityName}
                    badgeTone={ann.priority >= 2 ? 'danger' : 'info'}
                    icon={<Bell size={20} color={colors.brand[600]} />}
                    onPress={() =>
                      router.push({
                        pathname: '/(resident)/community',
                        params: { section: 'announcements' }
                      })
                    }
                  />
                ))
              )}
            </View>

            {/* ACCESO RÁPIDO A VEHÍCULOS */}
            <ActionCard
              title="Mis Vehículos y Cajones"
              subtitle="Consulta o registra tus placas ligadas a tu departamento y visitas."
              icon={<Car size={22} color={colors.brand[600]} />}
              actionLabel="Administrar mis vehículos"
              actionVariant="secondary"
              onActionPress={() =>
                router.push({
                  pathname: '/(resident)/community',
                  params: { section: 'vehicles' }
                })
              }
            />
          </>
        )}
      </ScrollView>

      <BoardingPassSheet
        visible={!!selectedPassVisit}
        visitId={selectedPassVisit?.id || null}
        unitLabel={unitLabel}
        condominiumName={activeCondoName}
        vehiclePlate={selectedPassVisit?.vehiclePlate}
        onClose={() => setSelectedPassVisit(null)}
      />
    </View>
  )
}

function createStyles(colors: AppColors) {
  return StyleSheet.create({
    fill: { flex: 1, width: '100%' },
  root: {
    flex: 1, width: '100%',
    backgroundColor: colors.surface.background
  },
  content: {
    padding: spacing.xl,
    paddingBottom: 120,
    gap: spacing.lg
  },
  heroCard: {
    borderRadius: radius.xl,
    padding: spacing.xl,
    gap: spacing.xs,
    shadowColor: '#0f172a',
    shadowOpacity: 0.14,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4
  },
  heroCardClear: {
    backgroundColor: '#065f46'
  },
  heroCardPending: {
    backgroundColor: '#1e293b'
  },
  heroTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.sm
  },
  heroIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center'
  },
  heroCaption: {
    fontSize: 11,
    fontWeight: '800',
    color: 'rgba(255,255,255,0.75)',
    letterSpacing: 1
  },
  heroAmount: {
    fontSize: 36,
    fontWeight: '900',
    color: '#ffffff',
    letterSpacing: -0.5
  },
  heroSubtext: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.88)',
    lineHeight: 20,
    marginBottom: spacing.sm
  },
  heroCtaWrap: {
    marginTop: spacing.xs
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: colors.text.primary
  },
  sectionBlock: {
    gap: spacing.md
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between'
  },
  seeAllLink: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.brand[600]
  },
  quickGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md
  },
  quickTile: {
    width: '47%',
    flexGrow: 1,
    backgroundColor: colors.surface.card,
    borderRadius: radius.xl,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.surface.border,
    gap: 6,
    shadowColor: '#0f172a',
    shadowOpacity: 0.04,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1
  },
  quickIconCircle: {
    width: 52,
    height: 52,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4
  },
  quickTileTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: colors.text.primary
  },
  quickTileSub: {
    fontSize: 12,
    color: colors.text.secondary,
    fontWeight: '500'
  }
})
}
