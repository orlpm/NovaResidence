import React, { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View
} from 'react-native'
import { useRouter } from 'expo-router'
import {
  ScanLine,
  Package,
  Route,
  Keyboard,
  Search,
  LogIn,
  LogOut,
  CheckCircle2,
  Car,
  Users
} from 'lucide-react-native'
import {
  condominiumService,
  toDisplayableApiError,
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
  EmptyState
} from '../../src/components/ui'
import { radius, spacing, useThemeColors, type AppColors } from '../../src/theme/tokens'
import { haptics } from '../../src/lib/haptics'

export default function SecurityHomeScreen() {
  const colors = useThemeColors()
  const styles = React.useMemo(() => createStyles(colors), [colors])

  const router = useRouter()
  const { user, activeCondominiumId, setActiveCondominiumId } = useAuthStore()

  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [visits, setVisits] = useState<VisitListDto[]>([])
  const [unitMap, setUnitMap] = useState<Record<string, string>>({})
  const [searchQuery, setSearchQuery] = useState('')
  const [processingId, setProcessingId] = useState<string | null>(null)
  const [feedbackBanner, setFeedbackBanner] = useState<{
    message: string
    tone: 'success' | 'danger'
  } | null>(null)

  const showFeedback = (message: string, tone: 'success' | 'danger' = 'success') => {
    setFeedbackBanner({ message, tone })
    setTimeout(() => setFeedbackBanner(null), 3500)
  }

  const loadGateData = useCallback(async () => {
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

      if (!condoId) {
        setLoading(false)
        return
      }

      const [todayList, condoDetail] = await Promise.all([
        visitService.getTodayVisits(condoId).catch(() => []),
        condominiumService.getCondominiumById(condoId).catch(() => null)
      ])

      if (condoDetail?.buildings) {
        const map: Record<string, string> = {}
        for (const b of condoDetail.buildings) {
          for (const u of b.units || []) {
            map[u.id] = `${b.name} · Depto ${u.unitNumber}`
          }
        }
        setUnitMap(map)
      }

      setVisits(todayList)
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [user?.id, user?.condominiumId, activeCondominiumId, setActiveCondominiumId])

  useEffect(() => {
    loadGateData()
  }, [loadGateData])

  const handleDirectCheckIn = async (visit: VisitListDto) => {
    if (!user?.id) return
    setProcessingId(visit.id)
    try {
      if (visit.status === VisitStatus.Pending) {
        await visitService.approve(visit.id, user.id)
      }
      await visitService.checkIn(visit.id, user.id)
      haptics.success()
      showFeedback(`Entrada registrada: ${visit.visitorName}`, 'success')
      await loadGateData()
    } catch (err) {
      haptics.error()
      showFeedback(
        toDisplayableApiError(err, 'No se pudo registrar la entrada').message,
        'danger'
      )
    } finally {
      setProcessingId(null)
    }
  }

  const handleDirectCheckOut = async (visit: VisitListDto) => {
    if (!user?.id) return
    setProcessingId(visit.id)
    try {
      await visitService.checkOut(visit.id, user.id)
      haptics.medium()
      showFeedback(`Salida registrada: ${visit.visitorName}`, 'success')
      await loadGateData()
    } catch (err) {
      haptics.error()
      showFeedback(
        toDisplayableApiError(err, 'No se pudo registrar la salida').message,
        'danger'
      )
    } finally {
      setProcessingId(null)
    }
  }

  const filteredVisits = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    const actionable = visits.filter((v) =>
      [
        VisitStatus.Pending,
        VisitStatus.Approved,
        VisitStatus.CheckedIn,
        VisitStatus.CheckedOut
      ].includes(v.status)
    )
    if (!q) return actionable
    return actionable.filter((v) => {
      const unitLabel = (unitMap[v.unitId] || '').toLowerCase()
      return (
        v.visitorName.toLowerCase().includes(q) ||
        (v.vehiclePlate || '').toLowerCase().includes(q) ||
        unitLabel.includes(q)
      )
    })
  }, [visits, searchQuery, unitMap])

  const insideCount = visits.filter((v) => v.status === VisitStatus.CheckedIn).length
  const expectedCount = visits.filter((v) =>
    [VisitStatus.Pending, VisitStatus.Approved].includes(v.status)
  ).length

  return (
    <View style={styles.root}>
      <CondominiumHeaderBar
        title="Caseta de Vigilancia"
        subtitle={`Por llegar: ${expectedCount} · En el sitio: ${insideCount}`}
        dark
      />

      {feedbackBanner ? (
        <View
          style={[
            styles.banner,
            feedbackBanner.tone === 'danger' ? styles.bannerDanger : styles.bannerSuccess
          ]}
        >
          <CheckCircle2 size={18} color="#ffffff" />
          <Text style={styles.bannerText}>{feedbackBanner.message}</Text>
        </View>
      ) : null}

      <ScrollView
        style={styles.fill} contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true)
              loadGateData()
            }}
          />
        }
        showsVerticalScrollIndicator={false}
      >
        {/* BOTÓN GIGANTE PRINCIPAL FIJO: ESCANEAR PASE QR */}
        <BigButton
          testID="security-hero-scan-button"
          label="ESCANEAR PASE QR"
          sublabel="Abre la cámara al instante para validar entrada o salida"
          variant="success"
          tactical
          icon={<ScanLine size={28} color="#ffffff" />}
          onPress={() => router.push('/(security)/scanner')}
          style={styles.heroScanBtn}
        />

        {/* 3 ACCESOS GRANDES TÁCTICOS */}
        <View style={styles.tacticalGrid}>
          <Pressable
            testID="security-quick-packages"
            onPress={() => {
              haptics.light()
              router.push('/(security)/packages')
            }}
            style={styles.tacticalTile}
          >
            <View style={[styles.tacticalIconBox, { backgroundColor: '#e0f2fe' }]}>
              <Package size={24} color={colors.brand[600]} />
            </View>
            <Text style={styles.tacticalTileLabel}>Registrar Paquete</Text>
          </Pressable>

          <Pressable
            testID="security-quick-rounds"
            onPress={() => {
              haptics.light()
              router.push('/(security)/rounds')
            }}
            style={styles.tacticalTile}
          >
            <View style={[styles.tacticalIconBox, { backgroundColor: '#fef3c7' }]}>
              <Route size={24} color={colors.warning.solid} />
            </View>
            <Text style={styles.tacticalTileLabel}>Iniciar Ronda</Text>
          </Pressable>

          <Pressable
            testID="security-quick-manual-code"
            onPress={() => {
              haptics.light()
              router.push({ pathname: '/(security)/scanner', params: { manual: '1' } })
            }}
            style={styles.tacticalTile}
          >
            <View style={[styles.tacticalIconBox, { backgroundColor: '#f1f5f9' }]}>
              <Keyboard size={24} color={colors.text.primary} />
            </View>
            <Text style={styles.tacticalTileLabel}>Entrada Manual</Text>
          </Pressable>
        </View>

        {/* VISITAS ESPERADAS HOY CON BUSCADOR INSTANTÁNEO */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Visitas Esperadas Hoy ({filteredVisits.length})</Text>
        </View>

        <View style={styles.searchBar}>
          <Search size={20} color={colors.text.muted} />
          <TextInput
            testID="security-visits-search-input"
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Buscar por nombre, placa o departamento…"
            placeholderTextColor={colors.text.muted}
            style={styles.searchInput}
          />
        </View>

        {loading ? (
          <CardSkeletonList count={3} />
        ) : filteredVisits.length === 0 ? (
          <EmptyState
            icon={<Users size={32} color={colors.brand[600]} />}
            title="Sin visitas coincidentes hoy"
            description="Usa el botón ESCANEAR PASE QR cuando llegue un visitante con código NRV."
          />
        ) : (
          filteredVisits.map((v) => {
            const isInside = v.status === VisitStatus.CheckedIn
            const canEnter =
              v.status === VisitStatus.Pending || v.status === VisitStatus.Approved
            const unitLabel = unitMap[v.unitId] || 'Unidad registrada'

            return (
              <ActionCard
                key={v.id}
                testID={`gate-visit-card-${v.id}`}
                title={v.visitorName}
                subtitle={`${unitLabel} · ${v.typeName} (${v.visitorCount} pers.)`}
                meta={
                  v.vehiclePlate
                    ? `Placa: ${v.vehiclePlate}`
                    : `Hora: ${new Date(v.expectedArrival).toLocaleTimeString('es-MX', {
                        hour: '2-digit',
                        minute: '2-digit'
                      })} · A pie`
                }
                badgeLabel={v.statusName}
                badgeTone={
                  isInside
                    ? 'info'
                    : canEnter
                      ? 'success'
                      : v.status === VisitStatus.CheckedOut
                        ? 'neutral'
                        : 'warning'
                }
                icon={
                  v.vehiclePlate ? (
                    <Car size={22} color={colors.brand[600]} />
                  ) : (
                    <Users size={22} color={colors.brand[600]} />
                  )
                }
              >
                {canEnter ? (
                  <BigButton
                    testID={`gate-checkin-${v.id}`}
                    label="DAR ENTRADA"
                    variant="success"
                    tactical
                    loading={processingId === v.id}
                    icon={<LogIn size={22} color="#ffffff" />}
                    onPress={() => handleDirectCheckIn(v)}
                  />
                ) : isInside ? (
                  <BigButton
                    testID={`gate-checkout-${v.id}`}
                    label="DAR SALIDA"
                    variant="primary"
                    tactical
                    loading={processingId === v.id}
                    icon={<LogOut size={22} color="#ffffff" />}
                    onPress={() => handleDirectCheckOut(v)}
                  />
                ) : null}
              </ActionCard>
            )
          })
        )}
      </ScrollView>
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
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md
  },
  bannerSuccess: {
    backgroundColor: colors.success.solid
  },
  bannerDanger: {
    backgroundColor: colors.danger.solid
  },
  bannerText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '800',
    flex: 1
  },
  content: {
    padding: spacing.xl,
    paddingBottom: 120,
    gap: spacing.md
  },
  heroScanBtn: {
    minHeight: 78,
    shadowColor: colors.success.solid,
    shadowOpacity: 0.35,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6
  },
  tacticalGrid: {
    flexDirection: 'row',
    gap: spacing.sm
  },
  tacticalTile: {
    flex: 1,
    minHeight: 96,
    backgroundColor: colors.surface.card,
    borderRadius: radius.lg,
    padding: spacing.md,
    borderWidth: 1.5,
    borderColor: colors.surface.border,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs
  },
  tacticalIconBox: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center'
  },
  tacticalTileLabel: {
    fontSize: 12,
    fontWeight: '800',
    color: colors.text.primary,
    textAlign: 'center'
  },
  sectionHeader: {
    marginTop: spacing.xs
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '900',
    color: colors.text.primary
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface.card,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderColor: colors.surface.border,
    paddingHorizontal: spacing.md,
    minHeight: 54,
    gap: spacing.sm
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    fontWeight: '600',
    color: colors.text.primary
  }
})
}
