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
import { useLocalSearchParams } from 'expo-router'
import {
  QrCode,
  Plus,
  Car,
  Footprints,
  ChevronDown,
  ChevronUp,
  Clock
} from 'lucide-react-native'
import {
  parkingService,
  residentService,
  toDisplayableApiError,
  VehicleDto,
  visitService,
  VisitListDto,
  VisitStatus,
  VisitType,
  visitTypeNames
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
import { BoardingPassSheet } from '../../src/components/resident/BoardingPassSheet'
import { radius, spacing, useThemeColors, type AppColors } from '../../src/theme/tokens'
import { haptics } from '../../src/lib/haptics'

type ArrivalPreset = 'now15' | 'in2h' | 'tomorrow10' | 'in4h'

function computeArrivalIso(preset: ArrivalPreset): string {
  const now = new Date()
  if (preset === 'now15') {
    return new Date(now.getTime() + 15 * 60 * 1000).toISOString()
  }
  if (preset === 'in2h') {
    return new Date(now.getTime() + 2 * 60 * 60 * 1000).toISOString()
  }
  if (preset === 'in4h') {
    return new Date(now.getTime() + 4 * 60 * 60 * 1000).toISOString()
  }
  const tomorrow = new Date(now)
  tomorrow.setDate(tomorrow.getDate() + 1)
  tomorrow.setHours(10, 0, 0, 0)
  return tomorrow.toISOString()
}

export default function ResidentVisitsScreen() {
  const colors = useThemeColors()
  const styles = React.useMemo(() => createStyles(colors), [colors])

  const params = useLocalSearchParams<{ openNew?: string }>()
  const { user, residentInfo, condominiums, activeCondominiumId } = useAuthStore()

  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [visits, setVisits] = useState<VisitListDto[]>([])
  const [vehicles, setVehicles] = useState<VehicleDto[]>([])
  const [unitId, setUnitId] = useState(residentInfo?.unitId || '')
  const [unitNumber, setUnitNumber] = useState(residentInfo?.unitNumber || '')
  const [condominiumId, setCondominiumId] = useState(
    residentInfo?.condominiumId || activeCondominiumId || ''
  )

  // 30-second progressive disclosure form state
  const [createSheetOpen, setCreateSheetOpen] = useState(false)
  const [visitorName, setVisitorName] = useState('')
  const [arrivalPreset, setArrivalPreset] = useState<ArrivalPreset>('now15')
  const [comesByCar, setComesByCar] = useState(false)
  const [selectedVehicleId, setSelectedVehicleId] = useState<string>('')
  const [vehiclePlate, setVehiclePlate] = useState('')
  const [vehicleDescription, setVehicleDescription] = useState('')
  const [showMoreDetails, setShowMoreDetails] = useState(false)
  const [visitType, setVisitType] = useState<VisitType>(VisitType.Personal)
  const [visitorPhone, setVisitorPhone] = useState('')
  const [visitorCount, setVisitorCount] = useState('1')
  const [purpose, setPurpose] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  // Boarding pass modal state
  const [activePassVisitId, setActivePassVisitId] = useState<string | null>(null)
  const [activePassPlate, setActivePassPlate] = useState<string | null>(null)

  const activeCondoName =
    condominiums.find((c) => c.id === condominiumId)?.name || 'Residencial Pedregal Demo'

  const loadVisits = useCallback(async () => {
    if (!user?.id) {
      setLoading(false)
      return
    }
    try {
      const resident = residentInfo || (await residentService.getResidentInfo(user.id))
      const resolvedUnitId = resident?.unitId || ''
      const resolvedCondoId =
        resident?.condominiumId || activeCondominiumId || user.condominiumId || ''

      setUnitId(resolvedUnitId)
      setUnitNumber(resident?.unitNumber || '')
      setCondominiumId(resolvedCondoId)

      const [myVisits, unitVehicles] = await Promise.all([
        visitService.getMyVisits(user.id).catch(() => []),
        resolvedUnitId ? parkingService.getUnitVehicles(resolvedUnitId).catch(() => []) : []
      ])

      const sorted = [...myVisits].sort(
        (a, b) => new Date(b.expectedArrival).getTime() - new Date(a.expectedArrival).getTime()
      )
      setVisits(sorted)
      setVehicles(unitVehicles)
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [user?.id, user?.condominiumId, residentInfo, activeCondominiumId])

  useEffect(() => {
    loadVisits()
  }, [loadVisits])

  useEffect(() => {
    if (params.openNew === '1') {
      setCreateSheetOpen(true)
    }
  }, [params.openNew])

  const resetForm = () => {
    setVisitorName('')
    setArrivalPreset('now15')
    setComesByCar(false)
    setSelectedVehicleId('')
    setVehiclePlate('')
    setVehicleDescription('')
    setShowMoreDetails(false)
    setVisitType(VisitType.Personal)
    setVisitorPhone('')
    setVisitorCount('1')
    setPurpose('')
    setFormError(null)
  }

  const handleCreateVisit = async () => {
    if (!visitorName.trim()) {
      setFormError('Escribe el nombre de tu visitante.')
      return
    }
    if (!user?.id || !unitId || !condominiumId) {
      setFormError('No se pudo identificar tu departamento.')
      return
    }

    setFormError(null)
    setSubmitting(true)
    try {
      const expectedArrivalIso = computeArrivalIso(arrivalPreset)
      const createdId = await visitService.create({
        condominiumId,
        unitId,
        requestedById: user.id,
        visitorName: visitorName.trim(),
        type: visitType,
        expectedArrival: expectedArrivalIso,
        visitorPhone: visitorPhone.trim() || null,
        visitorCount: Math.max(1, parseInt(visitorCount, 10) || 1),
        vehiclePlate: comesByCar ? vehiclePlate.trim().toUpperCase() || null : null,
        vehicleDescription: comesByCar ? vehicleDescription.trim() || null : null,
        residentVehicleId: comesByCar && selectedVehicleId ? selectedVehicleId : null,
        purpose: purpose.trim() || null
      })

      haptics.success()
      const savedPlate = comesByCar ? vehiclePlate.trim().toUpperCase() || null : null
      setCreateSheetOpen(false)
      resetForm()
      await loadVisits()

      if (createdId) {
        setActivePassPlate(savedPlate)
        setActivePassVisitId(createdId)
      }
    } catch (err) {
      const apiErr = toDisplayableApiError(err, 'No se pudo crear el pase de visita.')
      setFormError(apiErr.message)
    } finally {
      setSubmitting(false)
    }
  }

  const handleCancelVisit = async (visitId: string) => {
    try {
      await visitService.cancel(visitId)
      haptics.warning()
      await loadVisits()
    } catch {
      // Ignore error
    }
  }

  const unitLabel = unitNumber ? `Depto ${unitNumber}` : 'Mi Unidad'

  return (
    <View style={styles.root}>
      <CondominiumHeaderBar
        title="Visitas y Pases QR"
        subtitle={`Pases tipo Wallet · ${unitLabel}`}
      />

      <ScrollView
        style={styles.fill} contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true)
              loadVisits()
            }}
          />
        }
        showsVerticalScrollIndicator={false}
      >
        <BigButton
          testID="open-new-visit-sheet-button"
          label="Nueva Visita QR en 30 segundos"
          sublabel="Genera un pase NRV listo para compartir por WhatsApp"
          icon={<Plus size={20} color="#ffffff" />}
          onPress={() => {
            resetForm()
            setCreateSheetOpen(true)
          }}
        />

        {loading ? (
          <CardSkeletonList count={3} />
        ) : visits.length === 0 ? (
          <EmptyState
            icon={<QrCode size={32} color={colors.brand[600]} />}
            title="Aún no tienes visitas registradas"
            description="Crea un pase QR en segundos para que tu invitado entre sin filas en caseta."
            actionLabel="Crear mi primera visita QR"
            onActionPress={() => setCreateSheetOpen(true)}
          />
        ) : (
          visits.map((visit) => {
            const canShowQr = [
              VisitStatus.Pending,
              VisitStatus.Approved,
              VisitStatus.CheckedIn
            ].includes(visit.status)

            const canCancel = [VisitStatus.Pending, VisitStatus.Approved].includes(visit.status)

            const badgeTone =
              visit.status === VisitStatus.CheckedIn
                ? 'info'
                : visit.status === VisitStatus.Approved
                  ? 'success'
                  : visit.status === VisitStatus.Pending
                    ? 'warning'
                    : visit.status === VisitStatus.Rejected
                      ? 'danger'
                      : 'neutral'

            return (
              <ActionCard
                key={visit.id}
                testID={`visit-card-${visit.id}`}
                title={visit.visitorName}
                subtitle={`${visit.typeName} · ${visit.visitorCount} persona(s)${
                  visit.vehiclePlate ? ` · Placa ${visit.vehiclePlate}` : ' · A pie'
                }`}
                meta={`Llegada: ${new Date(visit.expectedArrival).toLocaleString('es-MX', {
                  day: 'numeric',
                  month: 'short',
                  hour: '2-digit',
                  minute: '2-digit'
                })}`}
                badgeLabel={visit.statusName}
                badgeTone={badgeTone}
                icon={<QrCode size={22} color={colors.brand[600]} />}
                actionLabel={canShowQr ? 'Ver Pase QR' : undefined}
                onActionPress={
                  canShowQr
                    ? () => {
                        setActivePassPlate(visit.vehiclePlate)
                        setActivePassVisitId(visit.id)
                      }
                    : undefined
                }
                secondaryActionLabel={canCancel ? 'Cancelar' : undefined}
                onSecondaryActionPress={canCancel ? () => handleCancelVisit(visit.id) : undefined}
              />
            )
          })
        )}
      </ScrollView>

      {/* FORMULARIO DE 30 SEGUNDOS (DIVULGACIÓN PROGRESIVA) */}
      <BottomSheet
        visible={createSheetOpen}
        title="Nueva Visita QR (30 seg)"
        subtitle={`Acceso para ${unitLabel}`}
        onClose={() => setCreateSheetOpen(false)}
      >
        {formError ? (
          <View style={styles.errorBanner}>
            <Text style={styles.errorText}>{formError}</Text>
          </View>
        ) : null}

        {/* 1. Nombre del visitante */}
        <View style={styles.fieldGroup}>
          <Text style={styles.label}>1. ¿Quién te visita?</Text>
          <TextInput
            testID="visit-name-input"
            value={visitorName}
            onChangeText={setVisitorName}
            placeholder="Nombre completo del visitante"
            placeholderTextColor={colors.text.muted}
            style={styles.input}
          />
        </View>

        {/* 2. Cuándo llega (Chips rápidos) */}
        <View style={styles.fieldGroup}>
          <Text style={styles.label}>2. ¿Cuándo llega?</Text>
          <View style={styles.chipsRow}>
            {[
              { id: 'now15' as ArrivalPreset, label: 'Hoy (En 15m)' },
              { id: 'in2h' as ArrivalPreset, label: 'Hoy (+2 hrs)' },
              { id: 'tomorrow10' as ArrivalPreset, label: 'Mañana 10 AM' },
              { id: 'in4h' as ArrivalPreset, label: 'Elegir (+4 hrs)' }
            ].map((chip) => {
              const active = arrivalPreset === chip.id
              return (
                <Pressable
                  key={chip.id}
                  onPress={() => {
                    haptics.light()
                    setArrivalPreset(chip.id)
                  }}
                  style={[styles.chip, active && styles.chipActive]}
                >
                  <Clock size={14} color={active ? '#ffffff' : colors.text.secondary} />
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>
                    {chip.label}
                  </Text>
                </Pressable>
              )
            })}
          </View>
        </View>

        {/* 3. ¿Viene en auto o a pie? (Selector de 1 toque) */}
        <View style={styles.fieldGroup}>
          <Text style={styles.label}>3. ¿Cómo ingresa?</Text>
          <View style={styles.modeToggleRow}>
            <Pressable
              onPress={() => {
                haptics.light()
                setComesByCar(false)
              }}
              style={[styles.modeBtn, !comesByCar && styles.modeBtnActive]}
            >
              <Footprints size={18} color={!comesByCar ? '#ffffff' : colors.text.secondary} />
              <Text style={[styles.modeBtnText, !comesByCar && styles.modeBtnTextActive]}>
                A pie
              </Text>
            </Pressable>

            <Pressable
              testID="visit-mode-vehicle-button"
              onPress={() => {
                haptics.light()
                setComesByCar(true)
              }}
              style={[styles.modeBtn, comesByCar && styles.modeBtnActive]}
            >
              <Car size={18} color={comesByCar ? '#ffffff' : colors.text.secondary} />
              <Text style={[styles.modeBtnText, comesByCar && styles.modeBtnTextActive]}>
                En vehículo
              </Text>
            </Pressable>
          </View>

          {comesByCar ? (
            <View style={styles.vehicleSubBox}>
              {vehicles.length > 0 ? (
                <View style={styles.fieldGroup}>
                  <Text style={styles.subLabel}>Elegir vehículo registrado de tu unidad:</Text>
                  <View style={styles.chipsRow}>
                    {vehicles.map((v) => {
                      const isSel = selectedVehicleId === v.id
                      return (
                        <Pressable
                          key={v.id}
                          onPress={() => {
                            if (isSel) {
                              setSelectedVehicleId('')
                              setVehiclePlate('')
                              setVehicleDescription('')
                            } else {
                              setSelectedVehicleId(v.id)
                              setVehiclePlate(v.plate)
                              setVehicleDescription([v.brand, v.color].filter(Boolean).join(' '))
                            }
                          }}
                          style={[styles.chip, isSel && styles.chipActive]}
                        >
                          <Text style={[styles.chipText, isSel && styles.chipTextActive]}>
                            {v.plate} · {v.brand}
                          </Text>
                        </Pressable>
                      )
                    })}
                  </View>
                </View>
              ) : null}

              <TextInput
                testID="visit-plate-input"
                value={vehiclePlate}
                onChangeText={(txt) => {
                  setSelectedVehicleId('')
                  setVehiclePlate(txt.toUpperCase())
                }}
                autoCapitalize="characters"
                placeholder="Placa del vehículo (ej. ABC-123)"
                placeholderTextColor={colors.text.muted}
                style={styles.input}
              />
              <TextInput
                value={vehicleDescription}
                onChangeText={setVehicleDescription}
                placeholder="Marca y color (opcional, ej. Mazda Rojo)"
                placeholderTextColor={colors.text.muted}
                style={styles.input}
              />
            </View>
          ) : null}
        </View>

        {/* Más detalles colapsados */}
        <Pressable
          onPress={() => setShowMoreDetails((prev) => !prev)}
          style={styles.moreDetailsToggle}
        >
          <Text style={styles.moreDetailsText}>Más detalles (opcional)</Text>
          {showMoreDetails ? (
            <ChevronUp size={18} color={colors.brand[600]} />
          ) : (
            <ChevronDown size={18} color={colors.brand[600]} />
          )}
        </Pressable>

        {showMoreDetails ? (
          <View style={styles.moreDetailsBox}>
            <Text style={styles.subLabel}>Tipo de visita</Text>
            <View style={styles.chipsRow}>
              {[
                VisitType.Personal,
                VisitType.Delivery,
                VisitType.Service,
                VisitType.Contractor
              ].map((t) => {
                const active = visitType === t
                return (
                  <Pressable
                    key={t}
                    onPress={() => setVisitType(t)}
                    style={[styles.chip, active && styles.chipActive]}
                  >
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>
                      {visitTypeNames[t]}
                    </Text>
                  </Pressable>
                )
              })}
            </View>

            <TextInput
              value={visitorPhone}
              onChangeText={setVisitorPhone}
              keyboardType="phone-pad"
              placeholder="Teléfono del visitante"
              placeholderTextColor={colors.text.muted}
              style={styles.input}
            />

            <TextInput
              value={visitorCount}
              onChangeText={setVisitorCount}
              keyboardType="number-pad"
              placeholder="Cantidad de personas (1)"
              placeholderTextColor={colors.text.muted}
              style={styles.input}
            />

            <TextInput
              value={purpose}
              onChangeText={setPurpose}
              placeholder="Motivo o nota para caseta"
              placeholderTextColor={colors.text.muted}
              style={styles.input}
            />
          </View>
        ) : null}

        <BigButton
          testID="submit-new-visit-button"
          label="Generar Pase QR Ahora"
          variant="primary"
          loading={submitting}
          icon={<QrCode size={20} color="#ffffff" />}
          onPress={handleCreateVisit}
        />
      </BottomSheet>

      {/* BOARDING PASS MODAL */}
      <BoardingPassSheet
        visible={!!activePassVisitId}
        visitId={activePassVisitId}
        unitLabel={unitLabel}
        condominiumName={activeCondoName}
        vehiclePlate={activePassPlate}
        onClose={() => setActivePassVisitId(null)}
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
    gap: spacing.md
  },
  errorBanner: {
    backgroundColor: colors.danger.bg,
    borderRadius: radius.md,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.danger.border
  },
  errorText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.danger.text
  },
  fieldGroup: {
    gap: spacing.xs
  },
  label: {
    fontSize: 15,
    fontWeight: '800',
    color: colors.text.primary
  },
  subLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.text.secondary
  },
  input: {
    backgroundColor: colors.surface.background,
    borderWidth: 1.5,
    borderColor: colors.surface.border,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.md,
    minHeight: 52,
    fontSize: 15,
    color: colors.text.primary
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    borderRadius: radius.full,
    backgroundColor: colors.surface.elevated,
    borderWidth: 1,
    borderColor: colors.surface.border
  },
  chipActive: {
    backgroundColor: colors.brand[600],
    borderColor: colors.brand[600]
  },
  chipText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.text.secondary
  },
  chipTextActive: {
    color: '#ffffff'
  },
  modeToggleRow: {
    flexDirection: 'row',
    gap: spacing.sm
  },
  modeBtn: {
    flex: 1,
    minHeight: 52,
    borderRadius: radius.lg,
    backgroundColor: colors.surface.elevated,
    borderWidth: 1.5,
    borderColor: colors.surface.border,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm
  },
  modeBtnActive: {
    backgroundColor: colors.brand[600],
    borderColor: colors.brand[600]
  },
  modeBtnText: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.text.secondary
  },
  modeBtnTextActive: {
    color: '#ffffff'
  },
  vehicleSubBox: {
    marginTop: spacing.sm,
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.surface.elevated
  },
  moreDetailsToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.sm
  },
  moreDetailsText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.brand[600]
  },
  moreDetailsBox: {
    gap: spacing.sm,
    paddingBottom: spacing.sm
  }
})
}
