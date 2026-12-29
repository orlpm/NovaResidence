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
import {
  Wrench,
  UserPlus,
  CheckCircle2,
  Shield,
  Sparkles,
  Briefcase
} from 'lucide-react-native'
import {
  condominiumService,
  IncidentListDto,
  IncidentPriority,
  incidentPriorityNames,
  incidentService,
  IncidentStatus,
  incidentStatusNames,
  IncidentType,
  incidentTypeNames,
  PERMISSIONS,
  providerAppointmentService,
  ProviderOptionDto,
  StaffUserItem,
  toDisplayableApiError,
  userManagementService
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
import { radius, spacing, useThemeColors, type AppColors } from '../../src/theme/tokens'
import { haptics } from '../../src/lib/haptics'

type TriageFilter = 'unassigned' | 'active' | 'resolved'

export default function AdminIncidentsScreen() {
  const colors = useThemeColors()
  const styles = React.useMemo(() => createStyles(colors), [colors])

  const { user, activeCondominiumId, setActiveCondominiumId, hasPermission, getActiveBuildingScope } =
    useAuthStore()

  // Respect SubAdmin permissions: INCIDENTS_ASSIGN is required to assign staff
  const canAssign = hasPermission(PERMISSIONS.INCIDENTS_ASSIGN)
  const canClose = hasPermission(PERMISSIONS.INCIDENTS_CLOSE)
  const canCreate = hasPermission(PERMISSIONS.INCIDENTS_CREATE)
  const canStepBack = hasPermission(PERMISSIONS.INCIDENTS_STEP_BACK)
  const buildingScope = getActiveBuildingScope()

  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [filter, setFilter] = useState<TriageFilter>('unassigned')
  const [incidents, setIncidents] = useState<IncidentListDto[]>([])
  const [staffList, setStaffList] = useState<StaffUserItem[]>([])
  const [providersList, setProvidersList] = useState<ProviderOptionDto[]>([])

  // Assign BottomSheet state
  const [assigningIncident, setAssigningIncident] = useState<IncidentListDto | null>(null)
  const [selectedAssigneeId, setSelectedAssigneeId] = useState<string>('')
  const [assignBusy, setAssignBusy] = useState(false)
  const [feedback, setFeedback] = useState<string | null>(null)
  const [stepBackIncident, setStepBackIncident] = useState<IncidentListDto | null>(null)
  const [stepBackReason, setStepBackReason] = useState('')
  const [stepBackBusy, setStepBackBusy] = useState(false)
  const [createOpen, setCreateOpen] = useState(false)
  const [createTitle, setCreateTitle] = useState('')
  const [createDescription, setCreateDescription] = useState('')
  const [createLocation, setCreateLocation] = useState('')
  const [createType, setCreateType] = useState<IncidentType>(IncidentType.Maintenance)
  const [createPriority, setCreatePriority] = useState<IncidentPriority>(IncidentPriority.Medium)
  const [createAssigneeId, setCreateAssigneeId] = useState('')
  const [createBusy, setCreateBusy] = useState(false)
  const [condominiumId, setCondominiumId] = useState(activeCondominiumId || '')

  const showToast = (msg: string) => {
    setFeedback(msg)
    setTimeout(() => setFeedback(null), 3500)
  }

  const loadIncidentsAndStaff = useCallback(async () => {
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
      const canPickStaff = canAssign || canCreate

      const [incList, staffRes, provRes] = await Promise.all([
        incidentService.getByCondominium(condoId).catch(() => []),
        canPickStaff ? userManagementService.getStaffUsers(condoId).catch(() => []) : [],
        canPickStaff ? providerAppointmentService.getProviders(condoId).catch(() => []) : []
      ])

      setIncidents(
        scopeBuildingId
          ? incList.filter(
              (inc) => !inc.buildingId || inc.buildingId === scopeBuildingId
            )
          : incList
      )
      setStaffList(staffRes.filter((s) => s.isActive))
      setProvidersList(provRes)
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [
    user?.id,
    user?.condominiumId,
    activeCondominiumId,
    canAssign,
    canCreate,
    setActiveCondominiumId,
    getActiveBuildingScope
  ])

  useEffect(() => {
    loadIncidentsAndStaff()
  }, [loadIncidentsAndStaff])

  const handleAssignSubmit = async () => {
    if (!assigningIncident || !selectedAssigneeId) return
    setAssignBusy(true)
    try {
      await incidentService.assign(assigningIncident.id, {
        assigneeId: selectedAssigneeId
      })
      await haptics.success()
      setAssigningIncident(null)
      setSelectedAssigneeId('')
      showToast('Incidencia asignada exitosamente')
      await loadIncidentsAndStaff()
    } catch (err) {
      await haptics.error()
      showToast(toDisplayableApiError(err, 'No se pudo asignar el responsable').message)
    } finally {
      setAssignBusy(false)
    }
  }

  const handleStepBack = async () => {
    if (!stepBackIncident || !stepBackReason.trim()) {
      showToast('Escribe por qué se regresa la incidencia')
      return
    }
    setStepBackBusy(true)
    try {
      await incidentService.stepBack(stepBackIncident.id, { reason: stepBackReason.trim() })
      await haptics.success()
      setStepBackIncident(null)
      setStepBackReason('')
      showToast('Incidencia regresada al estatus anterior')
      await loadIncidentsAndStaff()
    } catch (err) {
      await haptics.error()
      showToast(toDisplayableApiError(err, 'No se pudo regresar la incidencia').message)
    } finally {
      setStepBackBusy(false)
    }
  }

  const handleCreateIncident = async () => {
    if (!user?.id || !condominiumId || !createTitle.trim() || !createDescription.trim()) {
      showToast('Completa título y descripción')
      return
    }
    setCreateBusy(true)
    try {
      const createdId = await incidentService.create({
        condominiumId,
        reportedById: user.id,
        title: createTitle.trim(),
        description: createDescription.trim(),
        type: createType,
        priority: createPriority,
        location: createLocation.trim() || null
      })
      if (canAssign && createAssigneeId && createdId) {
        await incidentService.assign(createdId, { assigneeId: createAssigneeId })
      }
      await haptics.success()
      setCreateOpen(false)
      setCreateTitle('')
      setCreateDescription('')
      setCreateLocation('')
      setCreateAssigneeId('')
      showToast(createAssigneeId ? 'Incidencia creada y asignada' : 'Incidencia creada')
      await loadIncidentsAndStaff()
    } catch (err) {
      await haptics.error()
      showToast(toDisplayableApiError(err, 'No se pudo crear la incidencia').message)
    } finally {
      setCreateBusy(false)
    }
  }

  const handleCloseIncident = async (incidentId: string) => {
    try {
      await incidentService.close(incidentId)
      await haptics.success()
      showToast('Incidencia cerrada')
      await loadIncidentsAndStaff()
    } catch (err) {
      showToast(toDisplayableApiError(err, 'No se pudo cerrar la incidencia').message)
    }
  }

  const filteredIncidents = useMemo(() => {
    if (filter === 'unassigned') {
      return incidents.filter(
        (i) =>
          !i.assignedToName &&
          i.status !== IncidentStatus.Resolved &&
          i.status !== IncidentStatus.Closed
      )
    }
    if (filter === 'active') {
      return incidents.filter(
        (i) => i.status !== IncidentStatus.Resolved && i.status !== IncidentStatus.Closed
      )
    }
    return incidents.filter(
      (i) => i.status === IncidentStatus.Resolved || i.status === IncidentStatus.Closed
    )
  }, [incidents, filter])

  const unassignedCount = incidents.filter(
    (i) =>
      !i.assignedToName &&
      i.status !== IncidentStatus.Resolved &&
      i.status !== IncidentStatus.Closed
  ).length

  return (
    <View style={styles.root}>
      <CondominiumHeaderBar
        title="Triage de Incidencias"
        subtitle={
          buildingScope.buildingName
            ? `Alcance ${buildingScope.buildingName} · ${unassignedCount} sin asignar`
            : canAssign
              ? `${unassignedCount} sin asignar · Asignación en 1 toque`
              : 'Vista de seguimiento de incidencias (SubAdmin)'
        }
      />

      {canCreate ? (
        <View style={styles.createBar}>
          <BigButton
            testID="admin-create-incident-button"
            label="Nueva incidencia"
            onPress={() => setCreateOpen(true)}
            icon={<UserPlus size={18} color="#ffffff" />}
          />
        </View>
      ) : null}

      {feedback ? (
        <View style={styles.toastBanner}>
          <CheckCircle2 size={18} color="#ffffff" />
          <Text style={styles.toastText}>{feedback}</Text>
        </View>
      ) : null}

      <View style={styles.tabsRow}>
        {[
          { id: 'unassigned' as TriageFilter, label: `Sin asignar (${unassignedCount})` },
          { id: 'active' as TriageFilter, label: 'En curso / Abiertas' },
          { id: 'resolved' as TriageFilter, label: 'Resueltas' }
        ].map((tab) => {
          const active = filter === tab.id
          return (
            <Pressable
              key={tab.id}
              onPress={() => {
                haptics.light()
                setFilter(tab.id)
              }}
              style={[styles.tabPill, active && styles.tabPillActive]}
            >
              <Text style={[styles.tabPillText, active && styles.tabPillTextActive]}>
                {tab.label}
              </Text>
            </Pressable>
          )
        })}
      </View>

      <ScrollView
        style={styles.fill} contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true)
              loadIncidentsAndStaff()
            }}
          />
        }
        showsVerticalScrollIndicator={false}
      >
        {loading ? (
          <CardSkeletonList count={3} />
        ) : filteredIncidents.length === 0 ? (
          <EmptyState
            icon={<Wrench size={32} color={colors.brand[600]} />}
            title={
              filter === 'unassigned'
                ? 'Todas las incidencias tienen responsable'
                : 'No hay incidencias en esta vista'
            }
            description="Cambia de pestaña arriba o desliza para actualizar."
          />
        ) : (
          filteredIncidents.map((inc) => {
            const isOpenOrActive =
              inc.status !== IncidentStatus.Resolved && inc.status !== IncidentStatus.Closed

            return (
              <ActionCard
                key={inc.id}
                testID={`admin-incident-card-${inc.id}`}
                title={inc.title}
                subtitle={`${inc.typeName} · Reporta: ${inc.reportedByName}${
                  inc.unitNumber ? ` (Depto ${inc.unitNumber})` : ''
                }`}
                meta={`Responsable: ${inc.assignedToName || 'Sin asignar'} · Prioridad ${
                  incidentPriorityNames[inc.priority]
                }`}
                badgeLabel={inc.statusName || incidentStatusNames[inc.status]}
                badgeTone={
                  inc.status >= 3 ? 'success' : inc.assignedToName ? 'info' : 'warning'
                }
                icon={<Wrench size={22} color={colors.brand[600]} />}
                actionLabel={
                  canAssign && isOpenOrActive
                    ? inc.assignedToName
                      ? 'Reasignar responsable'
                      : 'Asignar responsable'
                    : canClose && inc.status === IncidentStatus.Resolved
                      ? 'Cerrar incidencia'
                      : undefined
                }
                onActionPress={
                  canAssign && isOpenOrActive
                    ? () => {
                        setAssigningIncident(inc)
                        setSelectedAssigneeId('')
                      }
                    : canClose && inc.status === IncidentStatus.Resolved
                      ? () => handleCloseIncident(inc.id)
                      : undefined
                }
                secondaryActionLabel={
                  canStepBack && inc.status !== IncidentStatus.Open
                    ? 'Regresar al estatus anterior'
                    : undefined
                }
                onSecondaryActionPress={
                  canStepBack && inc.status !== IncidentStatus.Open
                    ? () => {
                        setStepBackIncident(inc)
                        setStepBackReason('')
                      }
                    : undefined
                }
              />
            )
          })
        )}
      </ScrollView>

      {/* BOTTOM-SHEET LIMPIO PARA ELEGIR RESPONSABLE */}
      <BottomSheet
        visible={!!assigningIncident}
        title="Asignar Responsable"
        subtitle={assigningIncident?.title || ''}
        onClose={() => setAssigningIncident(null)}
      >
        <Text style={styles.sectionLabel}>Personal Interno del Condominio</Text>
        {staffList.map((staff) => {
          const isSelected = selectedAssigneeId === staff.id
          const roleName =
            staff.defaultRole === 'Maintenance'
              ? 'Mantenimiento'
              : staff.defaultRole === 'Cleaning'
                ? 'Limpieza'
                : 'Vigilancia'
          return (
            <Pressable
              key={staff.id}
              testID={`assign-staff-${staff.email}`}
              onPress={() => {
                haptics.light()
                setSelectedAssigneeId(staff.id)
              }}
              style={[styles.assigneeItem, isSelected && styles.assigneeItemActive]}
            >
              <View style={styles.assigneeIcon}>
                {staff.defaultRole === 'Cleaning' ? (
                  <Sparkles size={18} color={colors.brand[600]} />
                ) : staff.defaultRole === 'SecurityGuard' ? (
                  <Shield size={18} color={colors.warning.solid} />
                ) : (
                  <Wrench size={18} color={colors.brand[600]} />
                )}
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.assigneeName}>
                  {staff.firstName} {staff.lastName}
                </Text>
                <Text style={styles.assigneeMeta}>
                  {roleName} · {staff.assignedTasksCount} tarea(s) activa(s)
                </Text>
              </View>
              <StatusBadge label={roleName} tone="info" size="sm" />
            </Pressable>
          )
        })}

        {providersList.length > 0 ? (
          <>
            <Text style={styles.sectionLabel}>Proveedores Externos</Text>
            {providersList.map((prov) => {
              const isSelected = selectedAssigneeId === prov.id
              return (
                <Pressable
                  key={prov.id}
                  testID={`assign-provider-${prov.email}`}
                  onPress={() => {
                    haptics.light()
                    setSelectedAssigneeId(prov.id)
                  }}
                  style={[styles.assigneeItem, isSelected && styles.assigneeItemActive]}
                >
                  <View style={styles.assigneeIcon}>
                    <Briefcase size={18} color={colors.text.secondary} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.assigneeName}>{prov.name}</Text>
                    <Text style={styles.assigneeMeta}>{prov.email}</Text>
                  </View>
                  <StatusBadge label="Proveedor" tone="neutral" size="sm" />
                </Pressable>
              )
            })}
          </>
        ) : null}

        <BigButton
          testID="confirm-assign-incident-button"
          label="Confirmar Asignación"
          disabled={!selectedAssigneeId}
          loading={assignBusy}
          icon={<UserPlus size={20} color="#ffffff" />}
          onPress={handleAssignSubmit}
        />
      </BottomSheet>

      <BottomSheet
        visible={!!stepBackIncident}
        title="Regresar incidencia"
        subtitle={stepBackIncident ? `${stepBackIncident.title} · ${incidentStatusNames[stepBackIncident.status]}` : ''}
        onClose={() => setStepBackIncident(null)}
      >
        <Text style={styles.sectionLabel}>Motivo</Text>
        <TextInput
          testID="incident-step-back-reason"
          value={stepBackReason}
          onChangeText={setStepBackReason}
          placeholder="Ejemplo: la evidencia no corresponde al reporte."
          placeholderTextColor={colors.text.muted}
          multiline
          style={[styles.input, styles.textarea]}
        />
        <BigButton
          testID="confirm-step-back-button"
          label="Regresar al estatus anterior"
          loading={stepBackBusy}
          disabled={!stepBackReason.trim()}
          onPress={handleStepBack}
        />
      </BottomSheet>

      <BottomSheet
        visible={createOpen}
        title="Nueva incidencia"
        subtitle="Queda asignada al personal que elijas"
        onClose={() => setCreateOpen(false)}
      >
        <Text style={styles.sectionLabel}>Título</Text>
        <TextInput
          testID="admin-incident-title-input"
          value={createTitle}
          onChangeText={setCreateTitle}
          placeholder="Ejemplo: Fuga en cisterna"
          placeholderTextColor={colors.text.muted}
          style={styles.input}
        />
        <Text style={styles.sectionLabel}>Descripción</Text>
        <TextInput
          value={createDescription}
          onChangeText={setCreateDescription}
          placeholder="Qué hay que revisar y dónde."
          placeholderTextColor={colors.text.muted}
          multiline
          style={[styles.input, styles.textarea]}
        />
        <Text style={styles.sectionLabel}>Lugar</Text>
        <TextInput
          value={createLocation}
          onChangeText={setCreateLocation}
          placeholder="Ejemplo: Sótano Torre A"
          placeholderTextColor={colors.text.muted}
          style={styles.input}
        />
        <Text style={styles.sectionLabel}>Tipo</Text>
        <View style={styles.choiceRow}>
          {[
            IncidentType.Maintenance,
            IncidentType.Plumbing,
            IncidentType.Electrical,
            IncidentType.Cleaning,
            IncidentType.Security,
            IncidentType.CommonArea
          ].map((type) => (
            <Pressable
              key={type}
              onPress={() => setCreateType(type)}
              style={[styles.choiceChip, createType === type && styles.choiceChipActive]}
            >
              <Text style={[styles.choiceChipText, createType === type && styles.choiceChipTextActive]}>
                {incidentTypeNames[type]}
              </Text>
            </Pressable>
          ))}
        </View>
        <Text style={styles.sectionLabel}>Prioridad</Text>
        <View style={styles.choiceRow}>
          {[IncidentPriority.Low, IncidentPriority.Medium, IncidentPriority.High, IncidentPriority.Urgent].map((priority) => (
            <Pressable
              key={priority}
              onPress={() => setCreatePriority(priority)}
              style={[styles.choiceChip, createPriority === priority && styles.choiceChipActive]}
            >
              <Text style={[styles.choiceChipText, createPriority === priority && styles.choiceChipTextActive]}>
                {incidentPriorityNames[priority]}
              </Text>
            </Pressable>
          ))}
        </View>
        {canAssign ? (
          <>
            <Text style={styles.sectionLabel}>Asignar a</Text>
            <Pressable
              onPress={() => setCreateAssigneeId('')}
              style={[styles.assigneeItem, createAssigneeId === '' && styles.assigneeItemActive]}
            >
              <Text style={styles.assigneeName}>Sin asignar por ahora</Text>
            </Pressable>
            {staffList.map((staff) => (
              <Pressable
                key={staff.id}
                onPress={() => setCreateAssigneeId(staff.id)}
                style={[styles.assigneeItem, createAssigneeId === staff.id && styles.assigneeItemActive]}
              >
                <Text style={styles.assigneeName}>{staff.firstName} {staff.lastName}</Text>
                <Text style={styles.assigneeMeta}>{staff.defaultRole}</Text>
              </Pressable>
            ))}
          </>
        ) : null}
        <BigButton
          testID="confirm-create-incident-button"
          label={createAssigneeId ? 'Crear y asignar' : 'Crear incidencia'}
          loading={createBusy}
          onPress={handleCreateIncident}
        />
      </BottomSheet>
    </View>
  )
}

function createStyles(colors: AppColors) {
  return StyleSheet.create({
    fill: { flex: 1, width: '100%' },
  root: { flex: 1, width: '100%', backgroundColor: colors.surface.background },
  createBar: { paddingHorizontal: spacing.xl, paddingTop: spacing.md },
  input: {
    borderWidth: 1,
    borderColor: colors.surface.border,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    color: colors.text.primary,
    backgroundColor: colors.surface.background,
    marginBottom: spacing.sm
  },
  textarea: { minHeight: 88, textAlignVertical: 'top' },
  choiceRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.md },
  choiceChip: {
    borderWidth: 1,
    borderColor: colors.surface.border,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm
  },
  choiceChipActive: { backgroundColor: colors.brand[600], borderColor: colors.brand[600] },
  choiceChipText: { color: colors.text.secondary, fontWeight: '600' },
  choiceChipTextActive: { color: '#ffffff' },
  toastBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.success.solid,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md
  },
  toastText: { color: '#ffffff', fontSize: 14, fontWeight: '800', flex: 1 },
  tabsRow: {
    flexDirection: 'row',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    backgroundColor: colors.surface.card,
    borderBottomWidth: 1,
    borderBottomColor: colors.surface.border,
    gap: spacing.xs
  },
  tabPill: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: radius.lg,
    backgroundColor: colors.surface.elevated,
    alignItems: 'center'
  },
  tabPillActive: {
    backgroundColor: colors.brand[600]
  },
  tabPillText: {
    fontSize: 12,
    fontWeight: '800',
    color: colors.text.secondary
  },
  tabPillTextActive: {
    color: '#ffffff'
  },
  content: {
    padding: spacing.xl,
    paddingBottom: 120,
    gap: spacing.md
  },
  sectionLabel: {
    fontSize: 13,
    fontWeight: '800',
    color: colors.text.secondary,
    marginTop: spacing.xs
  },
  assigneeItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderColor: colors.surface.border,
    backgroundColor: colors.surface.background
  },
  assigneeItemActive: {
    borderColor: colors.brand[600],
    backgroundColor: colors.brand[50]
  },
  assigneeIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.surface.card,
    alignItems: 'center',
    justifyContent: 'center'
  },
  assigneeName: {
    fontSize: 15,
    fontWeight: '800',
    color: colors.text.primary
  },
  assigneeMeta: {
    fontSize: 12,
    color: colors.text.secondary
  }
})
}
