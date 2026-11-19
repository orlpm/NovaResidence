import React, { useCallback, useEffect, useState } from 'react'
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  View
} from 'react-native'
import { CalendarClock, Clock } from 'lucide-react-native'
import {
  condominiumService,
  ProviderAppointmentDto,
  providerAppointmentService
} from '@novaresidence/shared'
import { useAuthStore } from '../../src/stores/authStore'
import {
  ActionCard,
  CardSkeletonList,
  CondominiumHeaderBar,
  EmptyState
} from '../../src/components/ui'
import { spacing, useThemeColors, type AppColors } from '../../src/theme/tokens'

export default function FieldAgendaScreen() {
  const colors = useThemeColors()
  const styles = React.useMemo(() => createStyles(colors), [colors])

  const { user, activeCondominiumId, setActiveCondominiumId } = useAuthStore()

  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [appointments, setAppointments] = useState<ProviderAppointmentDto[]>([])

  const loadAgenda = useCallback(async () => {
    if (!user?.id) {
      setLoading(false)
      return
    }
    try {
      let list: ProviderAppointmentDto[] = []
      if (user.role === 'provider') {
        list = await providerAppointmentService.getByProvider(user.id).catch(() => [])
      } else {
        let condoId = activeCondominiumId || user.condominiumId || ''
        if (!condoId) {
          const condos = await condominiumService.getAllCondominiums(user.id).catch(() => [])
          if (condos[0]) {
            condoId = condos[0].id
            await setActiveCondominiumId(condoId)
          }
        }
        if (condoId) {
          list = await providerAppointmentService.getByCondominium(condoId).catch(() => [])
        }
      }

      setAppointments(list)
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [user?.id, user?.role, user?.condominiumId, activeCondominiumId, setActiveCondominiumId])

  useEffect(() => {
    loadAgenda()
  }, [loadAgenda])

  return (
    <View style={styles.root}>
      <CondominiumHeaderBar
        title="Agenda de Citas"
        subtitle="Visitas técnicas y servicios programados"
      />

      <ScrollView
        style={styles.fill} contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true)
              loadAgenda()
            }}
          />
        }
        showsVerticalScrollIndicator={false}
      >
        {loading ? (
          <CardSkeletonList count={3} />
        ) : appointments.length === 0 ? (
          <EmptyState
            icon={<CalendarClock size={32} color={colors.brand[600]} />}
            title="Sin citas programadas"
            description="Cuando administración agende una cita de servicio para el condominio, aparecerá aquí con fecha y notas."
          />
        ) : (
          appointments.map((item) => (
            <ActionCard
              key={item.id}
              title={item.title}
              subtitle={item.notes || 'Visita técnica programada'}
              meta={new Date(item.scheduledAt).toLocaleString('es-MX', {
                weekday: 'short',
                day: 'numeric',
                month: 'short',
                hour: '2-digit',
                minute: '2-digit'
              })}
              badgeLabel={item.statusName || 'Programada'}
              badgeTone={item.status === 0 ? 'info' : 'success'}
              icon={<Clock size={22} color={colors.brand[600]} />}
            />
          ))
        )}
      </ScrollView>
    </View>
  )
}

function createStyles(colors: AppColors) {
  return StyleSheet.create({
    fill: { flex: 1, width: '100%' },
  root: { flex: 1, width: '100%', backgroundColor: colors.surface.background },
  content: { padding: spacing.xl, paddingBottom: 120, gap: spacing.md }
})
}
