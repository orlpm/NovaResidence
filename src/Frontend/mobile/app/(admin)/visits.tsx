import React, { useCallback, useEffect, useState } from 'react'
import { RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { CheckCircle2, UserCheck, XCircle } from 'lucide-react-native'
import {
  condominiumService,
  PERMISSIONS,
  toDisplayableApiError,
  VisitListDto,
  visitService,
  VisitStatus
} from '@novaresidence/shared'
import { useAuthStore } from '../../src/stores/authStore'
import {
  ActionCard,
  BigButton,
  BottomSheet,
  CardSkeletonList,
  CondominiumHeaderBar,
  EmptyState
} from '../../src/components/ui'
import { spacing, useThemeColors, type AppColors } from '../../src/theme/tokens'
import { haptics } from '../../src/lib/haptics'

export default function AdminVisitsScreen() {
  const colors = useThemeColors()
  const styles = React.useMemo(() => createStyles(colors), [colors])
  const { user, activeCondominiumId, setActiveCondominiumId, hasPermission } = useAuthStore()
  const canManage = hasPermission(PERMISSIONS.SECURITY_MANAGE_VISITORS)

  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [visits, setVisits] = useState<VisitListDto[]>([])
  const [feedback, setFeedback] = useState<string | null>(null)
  const [rejecting, setRejecting] = useState<VisitListDto | null>(null)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)

  const showToast = (message: string) => {
    setFeedback(message)
    setTimeout(() => setFeedback(null), 3500)
  }

  const loadVisits = useCallback(async () => {
    if (!user?.id || !canManage) {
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
      if (!condoId) return
      const list = await visitService.getByCondominium(condoId, { status: VisitStatus.Pending })
      setVisits(list)
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [user?.id, user?.condominiumId, activeCondominiumId, canManage, setActiveCondominiumId])

  useEffect(() => {
    loadVisits()
  }, [loadVisits])

  const approve = async (visit: VisitListDto) => {
    if (!user?.id) return
    setBusy(true)
    try {
      await visitService.approve(visit.id, user.id)
      await haptics.success()
      showToast(`Visita aprobada: ${visit.visitorName}`)
      await loadVisits()
    } catch (error) {
      await haptics.error()
      showToast(toDisplayableApiError(error, 'No se pudo aprobar la visita').message)
    } finally {
      setBusy(false)
    }
  }

  const reject = async () => {
    if (!user?.id || !rejecting || !reason.trim()) return
    setBusy(true)
    try {
      await visitService.reject(rejecting.id, user.id, reason.trim())
      await haptics.success()
      setRejecting(null)
      setReason('')
      showToast(`Visita rechazada: ${rejecting.visitorName}`)
      await loadVisits()
    } catch (error) {
      await haptics.error()
      showToast(toDisplayableApiError(error, 'No se pudo rechazar la visita').message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <View style={styles.root}>
      <CondominiumHeaderBar
        title="Visitas pendientes"
        subtitle={canManage ? 'Aprueba o rechaza el acceso' : 'Esta vista requiere el permiso de visitantes'}
      />
      {feedback ? (
        <View style={styles.toast}>
          <Text style={styles.toastText}>{feedback}</Text>
        </View>
      ) : null}
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadVisits() }} />
        }
      >
        {!canManage ? (
          <EmptyState
            icon={<UserCheck size={32} color={colors.brand[600]} />}
            title="Sin permiso de visitantes"
            description="Cuando se asigne ese permiso a tu rol, podrás aprobar visitas desde aquí."
          />
        ) : loading ? (
          <CardSkeletonList count={3} />
        ) : visits.length === 0 ? (
          <EmptyState
            icon={<CheckCircle2 size={32} color={colors.success.solid} />}
            title="No hay visitas pendientes"
            description="Las solicitudes por autorizar aparecen en esta lista."
          />
        ) : (
          visits.map((visit) => (
            <ActionCard
              key={visit.id}
              testID={`pending-visit-${visit.id}`}
              title={visit.visitorName}
              subtitle={`${visit.typeName} · ${visit.purpose || 'Sin motivo'}`}
              meta={new Date(visit.expectedArrival).toLocaleString('es-MX', {
                day: 'numeric',
                month: 'short',
                hour: '2-digit',
                minute: '2-digit'
              })}
              badgeLabel="Pendiente"
              badgeTone="warning"
              icon={<UserCheck size={22} color={colors.brand[600]} />}
              actionLabel="Aprobar"
              onActionPress={() => approve(visit)}
              actionLoading={busy}
              secondaryActionLabel="Rechazar"
              onSecondaryActionPress={() => {
                setRejecting(visit)
                setReason('')
              }}
            />
          ))
        )}
      </ScrollView>
      <BottomSheet
        visible={!!rejecting}
        title="Rechazar visita"
        subtitle={rejecting?.visitorName || ''}
        onClose={() => setRejecting(null)}
      >
        <TextInput
          testID="reject-visit-reason"
          value={reason}
          onChangeText={setReason}
          placeholder="Ejemplo: el residente no confirmó la visita."
          placeholderTextColor={colors.text.muted}
          multiline
          style={styles.input}
        />
        <BigButton
          testID="confirm-reject-visit"
          label="Rechazar visita"
          loading={busy}
          disabled={!reason.trim()}
          icon={<XCircle size={18} color="#ffffff" />}
          onPress={reject}
        />
      </BottomSheet>
    </View>
  )
}

function createStyles(colors: AppColors) {
  return StyleSheet.create({
    root: { flex: 1, backgroundColor: colors.surface.background },
    content: { padding: spacing.xl, paddingBottom: 120 },
    toast: { backgroundColor: colors.brand[700], padding: spacing.md },
    toastText: { color: '#ffffff', fontWeight: '700' },
    input: {
      minHeight: 88,
      borderWidth: 1,
      borderColor: colors.surface.border,
      borderRadius: 12,
      padding: spacing.md,
      color: colors.text.primary,
      marginBottom: spacing.md,
      textAlignVertical: 'top'
    }
  })
}
