import React, { useCallback, useEffect, useState } from 'react'
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native'
import { Route } from 'lucide-react-native'
import {
  condominiumService,
  SecurityRoundDto,
  securityRoundService
} from '@novaresidence/shared'
import { useAuthStore } from '../../src/stores/authStore'
import {
  ActionCard,
  CardSkeletonList,
  CondominiumHeaderBar,
  EmptyState
} from '../../src/components/ui'
import { spacing, useThemeColors, type AppColors } from '../../src/theme/tokens'

export default function AdminRoundsScreen() {
  const colors = useThemeColors()
  const styles = React.useMemo(() => createStyles(colors), [colors])
  const { user, activeCondominiumId, setActiveCondominiumId } = useAuthStore()
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [rounds, setRounds] = useState<SecurityRoundDto[]>([])

  const loadRounds = useCallback(async () => {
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
      if (!condoId) return
      setRounds(await securityRoundService.getByCondominium(condoId).catch(() => []))
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [user?.id, user?.condominiumId, activeCondominiumId, setActiveCondominiumId])

  useEffect(() => {
    loadRounds()
  }, [loadRounds])

  return (
    <View style={styles.root}>
      <CondominiumHeaderBar
        title="Bitácora de rondas"
        subtitle="Lectura de lo que caseta ya registró"
      />
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadRounds() }} />
        }
      >
        {loading ? (
          <CardSkeletonList count={3} />
        ) : rounds.length === 0 ? (
          <EmptyState
            icon={<Route size={32} color={colors.brand[600]} />}
            title="Sin rondas registradas"
            description="Cuando caseta registre un recorrido, la nota aparecerá aquí."
          />
        ) : (
          rounds.map((round) => (
            <ActionCard
              key={round.id}
              testID={`admin-round-${round.id}`}
              title={round.area}
              subtitle={round.notes}
              meta={new Date(round.startedAt).toLocaleString('es-MX', {
                day: 'numeric',
                month: 'short',
                hour: '2-digit',
                minute: '2-digit'
              })}
              badgeLabel="Registrada"
              badgeTone="info"
              icon={<Route size={22} color={colors.brand[600]} />}
            />
          ))
        )}
      </ScrollView>
    </View>
  )
}

function createStyles(colors: AppColors) {
  return StyleSheet.create({
    root: { flex: 1, backgroundColor: colors.surface.background },
    content: { padding: spacing.xl, paddingBottom: 120 }
  })
}
