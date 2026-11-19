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
import { Package, Search, BellRing, CheckCircle2, Home } from 'lucide-react-native'
import {
  condominiumService,
  PackageDto,
  packageService,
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

const CARRIER_CHIPS = ['Amazon', 'Mercado Libre', 'DHL', 'FedEx', 'Otro'] as const

interface UnitOption {
  id: string
  unitNumber: string
  buildingName: string
  label: string
}

export default function SecurityPackagesScreen() {
  const colors = useThemeColors()
  const styles = React.useMemo(() => createStyles(colors), [colors])

  const { user, activeCondominiumId, setActiveCondominiumId } = useAuthStore()

  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [condominiumId, setCondominiumId] = useState(activeCondominiumId || '')
  const [units, setUnits] = useState<UnitOption[]>([])
  const [packages, setPackages] = useState<PackageDto[]>([])

  // 3-Touch Package State
  const [unitQuery, setUnitQuery] = useState('')
  const [selectedUnitId, setSelectedUnitId] = useState('')
  const [selectedCarrier, setSelectedCarrier] = useState<string>('Amazon')
  const [customNote, setCustomNote] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [feedback, setFeedback] = useState<string | null>(null)

  const loadPackagesData = useCallback(async () => {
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

      const [detail, pkgList] = await Promise.all([
        condominiumService.getCondominiumById(condoId).catch(() => null),
        packageService.getByCondominium(condoId).catch(() => [])
      ])

      if (detail?.buildings) {
        const opts: UnitOption[] = detail.buildings.flatMap((b) =>
          (b.units || []).map((u) => ({
            id: u.id,
            unitNumber: u.unitNumber,
            buildingName: b.name,
            label: `Depto ${u.unitNumber} (${b.name})`
          }))
        )
        setUnits(opts)
        if (!selectedUnitId && opts[0]) {
          setSelectedUnitId(opts[0].id)
        }
      }

      setPackages(pkgList)
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [user?.id, user?.condominiumId, activeCondominiumId, selectedUnitId, setActiveCondominiumId])

  useEffect(() => {
    loadPackagesData()
  }, [loadPackagesData])

  const filteredUnits = useMemo(() => {
    const q = unitQuery.trim().toLowerCase()
    if (!q) return units
    return units.filter(
      (u) =>
        u.unitNumber.toLowerCase().includes(q) ||
        u.buildingName.toLowerCase().includes(q) ||
        u.label.toLowerCase().includes(q)
    )
  }, [units, unitQuery])

  const handleNotifyResident = async () => {
    if (!condominiumId || !selectedUnitId) return
    setSubmitting(true)
    try {
      const description = customNote.trim() || `Paquete de ${selectedCarrier} recibido en caseta`
      await packageService.create({
        condominiumId,
        unitId: selectedUnitId,
        carrier: selectedCarrier,
        description
      })
      await haptics.success()
      const targetUnit = units.find((u) => u.id === selectedUnitId)
      setFeedback(
        `Notificación enviada a ${targetUnit?.label || 'la unidad'} (${selectedCarrier})`
      )
      setCustomNote('')
      setTimeout(() => setFeedback(null), 3500)
      await loadPackagesData()
    } catch (err) {
      await haptics.error()
      setFeedback(toDisplayableApiError(err, 'No se pudo registrar el paquete').message)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <View style={styles.root}>
      <CondominiumHeaderBar
        title="Paquetería en 3 Toques"
        subtitle="1. Unidad · 2. Paquetería · 3. Notificar al residente"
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
              loadPackagesData()
            }}
          />
        }
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* CARD DE CAPTURA EN 3 TOQUES */}
        <View style={styles.captureCard}>
          <Text style={styles.stepTitle}>Toque 1: Elige el Departamento</Text>
          <View style={styles.searchRow}>
            <Search size={18} color={colors.text.muted} />
            <TextInput
              testID="package-unit-search-input"
              value={unitQuery}
              onChangeText={setUnitQuery}
              placeholder="Filtrar unidad (ej. A-101)…"
              placeholderTextColor={colors.text.muted}
              style={styles.searchInput}
            />
          </View>

          <ScrollView
            horizontal
            style={styles.boundedRow}
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipsScroll}
          >
            {filteredUnits.map((u) => {
              const active = selectedUnitId === u.id
              return (
                <Pressable
                  key={u.id}
                  testID={`package-unit-chip-${u.unitNumber}`}
                  onPress={() => {
                    haptics.light()
                    setSelectedUnitId(u.id)
                  }}
                  style={[styles.unitChip, active && styles.unitChipActive]}
                >
                  <Home size={15} color={active ? '#ffffff' : colors.text.secondary} />
                  <Text style={[styles.unitChipText, active && styles.unitChipTextActive]}>
                    {u.unitNumber}
                  </Text>
                </Pressable>
              )
            })}
          </ScrollView>

          <Text style={styles.stepTitle}>Toque 2: Elige la Paquetería</Text>
          <View style={styles.carrierGrid}>
            {CARRIER_CHIPS.map((carrier) => {
              const active = selectedCarrier === carrier
              return (
                <Pressable
                  key={carrier}
                  testID={`carrier-chip-${carrier}`}
                  onPress={() => {
                    haptics.light()
                    setSelectedCarrier(carrier)
                  }}
                  style={[styles.carrierChip, active && styles.carrierChipActive]}
                >
                  <Text
                    style={[styles.carrierChipText, active && styles.carrierChipTextActive]}
                  >
                    {carrier}
                  </Text>
                </Pressable>
              )
            })}
          </View>

          <TextInput
            value={customNote}
            onChangeText={setCustomNote}
            placeholder="Nota opcional (ej. Caja mediana / Sobre)"
            placeholderTextColor={colors.text.muted}
            style={styles.noteInput}
          />

          <BigButton
            testID="notify-resident-package-button"
            label="Notificar al residente"
            sublabel="Registra el paquete y envía «Paquete recibido»"
            variant="success"
            tactical
            loading={submitting}
            disabled={!selectedUnitId}
            icon={<BellRing size={22} color="#ffffff" />}
            onPress={handleNotifyResident}
          />
        </View>

        <Text style={styles.sectionTitle}>Paquetes Recibidos Hoy / Recientes</Text>

        {loading ? (
          <CardSkeletonList count={2} />
        ) : packages.length === 0 ? (
          <EmptyState
            icon={<Package size={32} color={colors.brand[600]} />}
            title="Sin paquetes registrados"
            description="Los paquetes capturados arriba aparecerán aquí y avisarán al departamento."
          />
        ) : (
          packages.map((pkg) => (
            <ActionCard
              key={pkg.id}
              title={`${pkg.carrier} · Depto ${pkg.unitNumber}`}
              subtitle={pkg.description}
              meta={new Date(pkg.receivedAt).toLocaleString('es-MX', {
                day: 'numeric',
                month: 'short',
                hour: '2-digit',
                minute: '2-digit'
              })}
              badgeLabel={pkg.statusName}
              badgeTone="info"
              icon={<Package size={22} color={colors.brand[600]} />}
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
  stepTitle: {
    fontSize: 15,
    fontWeight: '900',
    color: colors.text.primary
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface.background,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.surface.border,
    paddingHorizontal: spacing.md,
    minHeight: 48,
    gap: spacing.xs
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: colors.text.primary
  },
  boundedRow: {
    width: '100%',
    maxWidth: '100%'
  },
  chipsScroll: {
    gap: spacing.sm,
    paddingVertical: 4
  },
  unitChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 50,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.lg,
    backgroundColor: colors.surface.elevated,
    borderWidth: 1.5,
    borderColor: colors.surface.border
  },
  unitChipActive: {
    backgroundColor: colors.brand[600],
    borderColor: colors.brand[600]
  },
  unitChipText: {
    fontSize: 15,
    fontWeight: '800',
    color: colors.text.primary
  },
  unitChipTextActive: {
    color: '#ffffff'
  },
  carrierGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm
  },
  carrierChip: {
    minHeight: 52,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.lg,
    backgroundColor: colors.surface.elevated,
    borderWidth: 1.5,
    borderColor: colors.surface.border,
    alignItems: 'center',
    justifyContent: 'center'
  },
  carrierChipActive: {
    backgroundColor: '#0f172a',
    borderColor: '#0f172a'
  },
  carrierChipText: {
    fontSize: 14,
    fontWeight: '800',
    color: colors.text.primary
  },
  carrierChipTextActive: {
    color: '#ffffff'
  },
  noteInput: {
    backgroundColor: colors.surface.background,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.surface.border,
    paddingHorizontal: spacing.md,
    minHeight: 50,
    fontSize: 14,
    color: colors.text.primary
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '900',
    color: colors.text.primary,
    marginTop: spacing.xs
  }
})
}
