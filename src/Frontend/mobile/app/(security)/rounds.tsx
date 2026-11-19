import React, { useCallback, useEffect, useState } from 'react'
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View
} from 'react-native'
import { Route, CheckCircle2, ShieldCheck } from 'lucide-react-native'
import {
  condominiumService,
  SecurityRoundDto,
  securityRoundService,
  toDisplayableApiError
} from '@novaresidence/shared'
import { useAuthStore } from '../../src/stores/authStore'
import {
  ActionCard,
  BigButton,
  CardSkeletonList,
  CondominiumHeaderBar,
  EmptyState
} from '../../src/components/ui'
import { radius, spacing, useThemeColors, type AppColors } from '../../src/theme/tokens'
import { haptics } from '../../src/lib/haptics'

const QUICK_AREAS = [
  'Perímetro y Accesos',
  'Estacionamiento y Sótanos',
  'Lobby y Elevadores',
  'Jardín Central y Áreas Comunes',
  'Azotea y Cuarto de Máquinas'
] as const

export default function SecurityRoundsScreen() {
  const colors = useThemeColors()
  const styles = React.useMemo(() => createStyles(colors), [colors])

  const { user, activeCondominiumId, setActiveCondominiumId } = useAuthStore()

  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [condominiumId, setCondominiumId] = useState(activeCondominiumId || '')
  const [rounds, setRounds] = useState<SecurityRoundDto[]>([])

  const [selectedArea, setSelectedArea] = useState<string>(QUICK_AREAS[0])
  const [notes, setNotes] = useState('Sin novedad, puertas y luminarias en orden.')
  const [submitting, setSubmitting] = useState(false)
  const [feedback, setFeedback] = useState<string | null>(null)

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
      setCondominiumId(condoId)
      if (!condoId) {
        setLoading(false)
        return
      }

      const list = await securityRoundService.getByCondominium(condoId).catch(() => [])
      setRounds(list)
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [user?.id, user?.condominiumId, activeCondominiumId, setActiveCondominiumId])

  useEffect(() => {
    loadRounds()
  }, [loadRounds])

  const handleCreateRound = async () => {
    if (!condominiumId || !selectedArea.trim() || !notes.trim()) return
    setSubmitting(true)
    try {
      await securityRoundService.create({
        condominiumId,
        area: selectedArea.trim(),
        notes: notes.trim()
      })
      await haptics.success()
      setFeedback(`Ronda registrada: ${selectedArea}`)
      setTimeout(() => setFeedback(null), 3500)
      await loadRounds()
    } catch (err) {
      await haptics.error()
      setFeedback(toDisplayableApiError(err, 'No se pudo guardar la ronda').message)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <View style={styles.root}>
      <CondominiumHeaderBar
        title="Bitácora de Rondas"
        subtitle="Recorridos tácticos de vigilancia"
        dark
      />

      {feedback ? (
        <View style={styles.toastBanner}>
          <CheckCircle2 size={18} color="#ffffff" />
          <Text style={styles.toastText}>{feedback}</Text>
        </View>
      ) : null}

      <ScrollView
        style={styles.fill} contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true)
              loadRounds()
            }}
          />
        }
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.captureCard}>
          <Text style={styles.label}>Zona del recorrido</Text>
          <View style={styles.chipsWrap}>
            {QUICK_AREAS.map((area) => {
              const active = selectedArea === area
              return (
                <Pressable
                  key={area}
                  onPress={() => {
                    haptics.light()
                    setSelectedArea(area)
                  }}
                  style={[styles.areaChip, active && styles.areaChipActive]}
                >
                  <Text style={[styles.areaChipText, active && styles.areaChipTextActive]}>
                    {area}
                  </Text>
                </Pressable>
              )
            })}
          </View>

          <Text style={styles.label}>Observaciones de la ronda</Text>
          <TextInput
            testID="round-notes-input"
            value={notes}
            onChangeText={setNotes}
            multiline
            style={styles.input}
            placeholder="Anota cualquier hallazgo o novedad…"
            placeholderTextColor={colors.text.muted}
          />

          <BigButton
            testID="submit-security-round-button"
            label="REGISTRAR RONDA EN BITÁCORA"
            variant="primary"
            tactical
            loading={submitting}
            icon={<ShieldCheck size={22} color="#ffffff" />}
            onPress={handleCreateRound}
          />
        </View>

        <Text style={styles.sectionTitle}>Historial de Rondas</Text>

        {loading ? (
          <CardSkeletonList count={2} />
        ) : rounds.length === 0 ? (
          <EmptyState
            icon={<Route size={32} color={colors.brand[600]} />}
            title="Sin rondas registradas"
            description="Inicia tu primer recorrido seleccionando la zona arriba."
          />
        ) : (
          rounds.map((r) => (
            <ActionCard
              key={r.id}
              title={r.area}
              subtitle={r.notes}
              meta={new Date(r.startedAt).toLocaleString('es-MX', {
                day: 'numeric',
                month: 'short',
                hour: '2-digit',
                minute: '2-digit'
              })}
              badgeLabel="Completada"
              badgeTone="success"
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
    fill: { flex: 1, width: '100%' },
  root: { flex: 1, width: '100%', backgroundColor: colors.surface.background },
  toastBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.success.solid,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md
  },
  toastText: { color: '#ffffff', fontSize: 14, fontWeight: '800', flex: 1 },
  content: { padding: spacing.xl, paddingBottom: 120, gap: spacing.md },
  captureCard: {
    backgroundColor: colors.surface.card,
    borderRadius: radius.xl,
    padding: spacing.xl,
    borderWidth: 1.5,
    borderColor: colors.surface.border,
    gap: spacing.md
  },
  label: {
    fontSize: 15,
    fontWeight: '900',
    color: colors.text.primary
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm
  },
  areaChip: {
    paddingHorizontal: spacing.md,
    paddingVertical: 11,
    borderRadius: radius.lg,
    backgroundColor: colors.surface.elevated,
    borderWidth: 1.5,
    borderColor: colors.surface.border
  },
  areaChipActive: {
    backgroundColor: colors.brand[600],
    borderColor: colors.brand[600]
  },
  areaChipText: {
    fontSize: 13,
    fontWeight: '800',
    color: colors.text.primary
  },
  areaChipTextActive: {
    color: '#ffffff'
  },
  input: {
    backgroundColor: colors.surface.background,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderColor: colors.surface.border,
    padding: spacing.md,
    minHeight: 76,
    fontSize: 15,
    color: colors.text.primary,
    textAlignVertical: 'top'
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '900',
    color: colors.text.primary,
    marginTop: spacing.xs
  }
})
}
