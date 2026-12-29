import React, { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View
} from 'react-native'
import { Search, User, Car, Home, ParkingCircle } from 'lucide-react-native'
import {
  condominiumService,
  ParkingSpotDto,
  parkingService,
  PERMISSIONS,
  residentService,
  ResidentWithUnitDto,
  toDisplayableApiError,
  VehicleDto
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
import { radius, spacing, useThemeColors, type AppColors } from '../../src/theme/tokens'
import { haptics } from '../../src/lib/haptics'

type DirectoryScope = 'all' | 'residents' | 'vehicles' | 'spots'

export default function AdminDirectoryScreen() {
  const colors = useThemeColors()
  const styles = React.useMemo(() => createStyles(colors), [colors])

  const { user, activeCondominiumId, setActiveCondominiumId, getActiveBuildingScope, hasPermission } =
    useAuthStore()
  const canInvite = hasPermission(PERMISSIONS.RESIDENTS_CREATE)

  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [query, setQuery] = useState('')
  const [scope, setScope] = useState<DirectoryScope>('all')

  const [residents, setResidents] = useState<ResidentWithUnitDto[]>([])
  const [vehicles, setVehicles] = useState<VehicleDto[]>([])
  const [spots, setSpots] = useState<ParkingSpotDto[]>([])
  const buildingScope = getActiveBuildingScope()
  const [selectedResident, setSelectedResident] = useState<ResidentWithUnitDto | null>(null)
  const [invitationUrl, setInvitationUrl] = useState<string | null>(null)
  const [inviteBusy, setInviteBusy] = useState(false)
  const [inviteError, setInviteError] = useState<string | null>(null)

  const residentLabel = (type: string) => {
    if (type === 'Owner') return 'Propietario'
    if (type === 'Tenant') return 'Inquilino'
    if (type === 'FamilyMember') return 'Familiar'
    return 'Autorizado'
  }

  const loadDirectory = useCallback(async () => {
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

      const scopeBuildingId = getActiveBuildingScope().buildingId

      const [resList, vehList, spotList] = await Promise.all([
        residentService.getResidentsByCondominium(condoId).catch(() => []),
        parkingService.getVehicles(condoId).catch(() => []),
        parkingService.getSpots(condoId).catch(() => [])
      ])

      const scopedResidents = scopeBuildingId
        ? resList.filter((r) => r.buildingId === scopeBuildingId)
        : resList
      const scopedUnitNumbers = new Set(
        scopedResidents.map((r) => (r.unitNumber || '').toLowerCase()).filter(Boolean)
      )

      setResidents(scopedResidents)
      setVehicles(
        scopeBuildingId
          ? vehList.filter((v) =>
              scopedUnitNumbers.has((v.unitNumber || '').toLowerCase())
            )
          : vehList
      )
      setSpots(
        scopeBuildingId
          ? spotList.filter(
              (s) =>
                !s.unitNumber ||
                scopedUnitNumbers.has((s.unitNumber || '').toLowerCase())
            )
          : spotList
      )
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [user?.id, user?.condominiumId, activeCondominiumId, setActiveCondominiumId, getActiveBuildingScope])

  useEffect(() => {
    loadDirectory()
  }, [loadDirectory])

  const q = query.trim().toLowerCase()

  const matchedResidents = useMemo(() => {
    if (scope !== 'all' && scope !== 'residents') return []
    if (!q) return residents
    return residents.filter(
      (r) =>
        `${r.firstName} ${r.lastName}`.toLowerCase().includes(q) ||
        (r.unitNumber || '').toLowerCase().includes(q) ||
        (r.email || '').toLowerCase().includes(q) ||
        (r.buildingName || '').toLowerCase().includes(q)
    )
  }, [residents, q, scope])

  const matchedVehicles = useMemo(() => {
    if (scope !== 'all' && scope !== 'vehicles') return []
    if (!q) return vehicles
    return vehicles.filter(
      (v) =>
        v.plate.toLowerCase().includes(q) ||
        v.brand.toLowerCase().includes(q) ||
        (v.residentName || '').toLowerCase().includes(q) ||
        (v.unitNumber || '').toLowerCase().includes(q) ||
        (v.spotCode || '').toLowerCase().includes(q)
    )
  }, [vehicles, q, scope])

  const matchedSpots = useMemo(() => {
    if (scope !== 'all' && scope !== 'spots') return []
    if (!q) return spots
    return spots.filter(
      (s) =>
        s.code.toLowerCase().includes(q) ||
        (s.assignedPlate || '').toLowerCase().includes(q) ||
        (s.residentName || '').toLowerCase().includes(q) ||
        (s.unitNumber || '').toLowerCase().includes(q)
    )
  }, [spots, q, scope])

  const totalMatches =
    matchedResidents.length + matchedVehicles.length + matchedSpots.length

  return (
    <View style={styles.root}>
      <CondominiumHeaderBar
        title="Buscador Ejecutivo"
        subtitle={
          buildingScope.buildingName
            ? `Alcance ${buildingScope.buildingName} · Residentes, depts y placas`
            : 'Residentes, departamentos, placas y cajones'
        }
      />

      <View style={styles.topSearchZone}>
        <View style={styles.searchBar}>
          <Search size={20} color={colors.text.muted} />
          <TextInput
            testID="admin-directory-search-input"
            value={query}
            onChangeText={setQuery}
            placeholder="Busca nombre, depto (A-101), placa o cajón…"
            placeholderTextColor={colors.text.muted}
            style={styles.searchInput}
          />
        </View>

        <View style={styles.scopeRow}>
          {[
            { id: 'all' as DirectoryScope, label: 'Todo' },
            { id: 'residents' as DirectoryScope, label: `Residentes (${residents.length})` },
            { id: 'vehicles' as DirectoryScope, label: `Placas (${vehicles.length})` },
            { id: 'spots' as DirectoryScope, label: `Cajones (${spots.length})` }
          ].map((item) => {
            const active = scope === item.id
            return (
              <Pressable
                key={item.id}
                onPress={() => {
                  haptics.light()
                  setScope(item.id)
                }}
                style={[styles.scopeChip, active && styles.scopeChipActive]}
              >
                <Text style={[styles.scopeChipText, active && styles.scopeChipTextActive]}>
                  {item.label}
                </Text>
              </Pressable>
            )
          })}
        </View>
      </View>

      <ScrollView
        style={styles.fill} contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true)
              loadDirectory()
            }}
          />
        }
        showsVerticalScrollIndicator={false}
      >
        {loading ? (
          <CardSkeletonList count={3} />
        ) : totalMatches === 0 ? (
          <EmptyState
            icon={<Search size={32} color={colors.brand[600]} />}
            title="Sin resultados para tu búsqueda"
            description="Prueba buscando por número de unidad, apellido del residente o placa del vehículo."
          />
        ) : (
          <>
            {matchedResidents.length > 0 ? (
              <View style={styles.groupBlock}>
                <Text style={styles.groupTitle}>
                  Residentes y Unidades ({matchedResidents.length})
                </Text>
                {matchedResidents.map((res) => (
                  <ActionCard
                    key={res.id}
                    testID={`directory-resident-${res.id}`}
                    title={`${res.firstName} ${res.lastName}`}
                    subtitle={`${res.buildingName} · Depto ${res.unitNumber}`}
                    meta={`${res.email}${res.phoneNumber ? ` · Tel. ${res.phoneNumber}` : ''}`}
                    badgeLabel={residentLabel(res.type)}
                    badgeTone={res.isActive ? 'success' : 'neutral'}
                    icon={<User size={22} color={colors.brand[600]} />}
                    onPress={() => {
                      setInvitationUrl(null)
                      setInviteError(null)
                      setSelectedResident(res)
                    }}
                  />
                ))}
              </View>
            ) : null}

            {matchedVehicles.length > 0 ? (
              <View style={styles.groupBlock}>
                <Text style={styles.groupTitle}>
                  Vehículos y Placas ({matchedVehicles.length})
                </Text>
                {matchedVehicles.map((v) => (
                  <ActionCard
                    key={v.id}
                    title={`${v.plate} · ${v.brand}${v.color ? ` ${v.color}` : ''}`}
                    subtitle={`Titular: ${v.residentName || 'Residente'} · Depto ${
                      v.unitNumber || '-'
                    }`}
                    meta={`${
                      v.spotCode ? `Cajón ${v.spotCode}` : 'Sin cajón'
                    } · ${v.relatedVisits} visita(s) registrada(s)`}
                    badgeLabel={v.spotCode || 'Placa activa'}
                    badgeTone="info"
                    icon={<Car size={22} color={colors.brand[600]} />}
                  />
                ))}
              </View>
            ) : null}

            {matchedSpots.length > 0 ? (
              <View style={styles.groupBlock}>
                <Text style={styles.groupTitle}>
                  Cajones de Estacionamiento ({matchedSpots.length})
                </Text>
                {matchedSpots.map((s) => (
                  <ActionCard
                    key={s.id}
                    title={`Cajón ${s.code}`}
                    subtitle={
                      s.residentName
                        ? `Asignado a ${s.residentName} (Depto ${s.unitNumber || '-'})`
                        : 'Cajón disponible sin asignar'
                    }
                    meta={s.assignedPlate ? `Placa ligada: ${s.assignedPlate}` : 'Sin placa'}
                    badgeLabel={s.residentId ? 'Ocupado' : 'Libre'}
                    badgeTone={s.residentId ? 'info' : 'success'}
                    icon={<ParkingCircle size={22} color={colors.brand[600]} />}
                  />
                ))}
              </View>
            ) : null}
          </>
        )}
      </ScrollView>

      <BottomSheet
        visible={!!selectedResident}
        title={selectedResident ? `${selectedResident.firstName} ${selectedResident.lastName}` : 'Residente'}
        subtitle={selectedResident ? residentLabel(selectedResident.type) : ''}
        onClose={() => setSelectedResident(null)}
      >
        {selectedResident ? (
          <View style={styles.detailBlock}>
            <Text style={styles.detailLine}>Unidad: {selectedResident.buildingName} · Depto {selectedResident.unitNumber}</Text>
            <Text style={styles.detailLine}>Correo: {selectedResident.email || 'Sin correo'}</Text>
            <Text style={styles.detailLine}>Teléfono: {selectedResident.phoneNumber || 'Sin teléfono'}</Text>
            <Text style={styles.detailLine}>
              Mantenimiento: {
                selectedResident.type === 'Owner' || selectedResident.paysMaintenanceFees
                  ? 'Esta persona paga el mantenimiento'
                  : selectedResident.type === 'Tenant'
                    ? 'El mantenimiento queda a cargo del propietario'
                    : 'No paga mantenimiento'
              }
            </Text>
            <Text testID="directory-resident-account" style={styles.detailLine}>
              Cuenta: {selectedResident.isRegistered ? 'Registrada' : 'Sin cuenta'} · {selectedResident.isActive ? 'Activa' : 'Inactiva'}
            </Text>
            {canInvite && !selectedResident.isRegistered ? (
              <BigButton
                testID="directory-invite-resident"
                label={invitationUrl ? 'Compartir enlace de invitación' : 'Generar invitación'}
                loading={inviteBusy}
                onPress={async () => {
                  if (invitationUrl) {
                    await Share.share({ message: invitationUrl })
                    return
                  }
                  setInviteBusy(true)
                  setInviteError(null)
                  try {
                    const result = await residentService.sendInvitation(selectedResident.id)
                    setInvitationUrl(result.invitationUrl)
                  } catch (error) {
                    setInviteError(toDisplayableApiError(error, 'No se pudo generar la invitación').message)
                  } finally {
                    setInviteBusy(false)
                  }
                }}
              />
            ) : null}
            {invitationUrl ? (
              <Text testID="directory-invitation-url" style={styles.detailLine}>{invitationUrl}</Text>
            ) : null}
            {inviteError ? <Text style={styles.detailError}>{inviteError}</Text> : null}
          </View>
        ) : null}
      </BottomSheet>
    </View>
  )
}

function createStyles(colors: AppColors) {
  return StyleSheet.create({
    fill: { flex: 1, width: '100%' },
  root: { flex: 1, width: '100%', backgroundColor: colors.surface.background },
  detailBlock: { gap: spacing.sm, paddingBottom: spacing.lg },
  detailLine: { color: colors.text.primary, fontSize: 15, lineHeight: 22 },
  detailError: { color: colors.danger.solid, fontSize: 14 },
  topSearchZone: {
    backgroundColor: colors.surface.card,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.surface.border,
    gap: spacing.sm
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface.background,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderColor: colors.surface.border,
    paddingHorizontal: spacing.md,
    minHeight: 52,
    gap: spacing.sm
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    color: colors.text.primary,
    fontWeight: '600'
  },
  scopeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs
  },
  scopeChip: {
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
    borderRadius: radius.full,
    backgroundColor: colors.surface.elevated
  },
  scopeChipActive: {
    backgroundColor: colors.brand[600]
  },
  scopeChipText: {
    fontSize: 12,
    fontWeight: '800',
    color: colors.text.secondary
  },
  scopeChipTextActive: {
    color: '#ffffff'
  },
  content: {
    padding: spacing.xl,
    paddingBottom: 120,
    gap: spacing.lg
  },
  groupBlock: {
    gap: spacing.md
  },
  groupTitle: {
    fontSize: 17,
    fontWeight: '900',
    color: colors.text.primary
  }
})
}
