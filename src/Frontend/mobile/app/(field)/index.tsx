import React, { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Image,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View
} from 'react-native'
import * as ImagePicker from 'expo-image-picker'
import {
  Wrench,
  Play,
  CheckCircle2,
  Camera,
  Image as ImageIcon,
  MapPin,
  AlertTriangle
} from 'lucide-react-native'
import {
  IncidentDetailDto,
  IncidentListDto,
  IncidentPriority,
  incidentPriorityNames,
  incidentService,
  IncidentStatus,
  incidentStatusNames,
  toDisplayableApiError,
  UploadableFile
} from '@novaresidence/shared'
import { useAuthStore } from '../../src/stores/authStore'
import {
  BigButton,
  BottomSheet,
  CardSkeletonList,
  CondominiumHeaderBar,
  EmptyState,
  StatusBadge,
  StatusTone
} from '../../src/components/ui'
import { resolveMediaUrl } from '../../src/config/env'
import { getRoleDisplayTitle } from '../../src/lib/roleRouting'
import { radius, spacing, useThemeColors, type AppColors } from '../../src/theme/tokens'
import { haptics } from '../../src/lib/haptics'

type FieldTab = 'pending' | 'in_progress' | 'done'

function priorityTone(priority: IncidentPriority): StatusTone {
  if (priority === IncidentPriority.Urgent || priority === IncidentPriority.High) {
    return 'danger'
  }
  if (priority === IncidentPriority.Medium) {
    return 'warning'
  }
  return 'info'
}

export default function FieldTasksScreen() {
  const colors = useThemeColors()
  const styles = React.useMemo(() => createStyles(colors), [colors])

  const { user, apiBaseUrl } = useAuthStore()

  const [activeTab, setActiveTab] = useState<FieldTab>('pending')
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [incidents, setIncidents] = useState<IncidentListDto[]>([])
  const [detailsMap, setDetailsMap] = useState<Record<string, IncidentDetailDto>>({})
  const [processingId, setProcessingId] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<string | null>(null)

  // Resolution BottomSheet state
  const [resolvingTask, setResolvingTask] = useState<IncidentListDto | null>(null)
  const [evidencePhoto, setEvidencePhoto] = useState<UploadableFile | null>(null)
  const [resolutionNote, setResolutionNote] = useState('')
  const [resolvingBusy, setResolvingBusy] = useState(false)

  const showToast = (msg: string) => {
    setFeedback(msg)
    setTimeout(() => setFeedback(null), 3500)
  }

  const loadTasks = useCallback(async () => {
    if (!user?.id) {
      setLoading(false)
      return
    }
    try {
      const assigned = await incidentService.getAssignedIncidents(user.id).catch(() => [])
      setIncidents(assigned)

      // Fetch attachment photos for cards that have attachments
      const withPhotos = assigned.filter((i) => i.attachmentCount > 0).slice(0, 8)
      const fetchedDetails = await Promise.all(
        withPhotos.map((item) => incidentService.getById(item.id).catch(() => null))
      )
      const nextMap: Record<string, IncidentDetailDto> = {}
      for (const det of fetchedDetails) {
        if (det) nextMap[det.id] = det
      }
      setDetailsMap(nextMap)
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [user?.id])

  useEffect(() => {
    loadTasks()
  }, [loadTasks])

  const handleStartWork = async (task: IncidentListDto) => {
    setProcessingId(task.id)
    try {
      if (task.status === IncidentStatus.Open) {
        await incidentService.acknowledge(task.id)
      }
      await incidentService.startProgress(task.id)
      await haptics.success()
      showToast(`Trabajo iniciado: ${task.title}`)
      await loadTasks()
      setActiveTab('in_progress')
    } catch (err) {
      await haptics.error()
      showToast(toDisplayableApiError(err, 'No se pudo iniciar la tarea').message)
    } finally {
      setProcessingId(null)
    }
  }

  const pickEvidencePhoto = async (fromCamera: boolean) => {
    try {
      const permission = fromCamera
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync()
      if (!permission.granted) {
        showToast(
          fromCamera
            ? 'Activa el permiso de la cámara para tomar la evidencia.'
            : 'Activa el permiso de fotos para adjuntar la evidencia.'
        )
        return
      }

      const res = fromCamera
        ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.82 })
        : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.82 })
      if (!res.canceled && res.assets[0]) {
        const asset = res.assets[0]
        setEvidencePhoto({
          uri: asset.uri,
          name: asset.fileName || `evidencia-${Date.now()}.jpg`,
          type: asset.mimeType || 'image/jpeg',
          size: asset.fileSize
        })
      }
    } catch (err) {
      showToast(toDisplayableApiError(err, 'No se pudo abrir la cámara o la galería.').message)
    }
  }

  const handleConfirmResolve = async () => {
    if (!resolvingTask || !user?.id) return
    if (!resolutionNote.trim()) {
      showToast('Escribe una nota breve sobre el trabajo realizado')
      return
    }

    setResolvingBusy(true)
    try {
      let uploadedEvidenceUrl: string | null = null
      if (evidencePhoto) {
        if (Platform.OS === 'web' && evidencePhoto.uri) {
          const blob = await fetch(evidencePhoto.uri).then((r) => r.blob())
          uploadedEvidenceUrl = await incidentService.uploadPhoto(blob)
        } else {
          uploadedEvidenceUrl = await incidentService.uploadPhoto(evidencePhoto)
        }
      }

      if (resolvingTask.status === IncidentStatus.Open) {
        await incidentService.acknowledge(resolvingTask.id).catch(() => {})
      }
      if (resolvingTask.status !== IncidentStatus.InProgress) {
        await incidentService.startProgress(resolvingTask.id).catch(() => {})
      }

      const finalNotes = uploadedEvidenceUrl
        ? `${resolutionNote.trim()}\nEvidencia fotográfica adjunta.`
        : resolutionNote.trim()

      await incidentService.resolve(resolvingTask.id, {
        resolvedById: user.id,
        resolutionNotes: finalNotes,
        actualCost: 0,
        evidenceUrl: uploadedEvidenceUrl
      })

      await haptics.success()
      setResolvingTask(null)
      setEvidencePhoto(null)
      setResolutionNote('')
      showToast('Tarea marcada como resuelta')
      await loadTasks()
      setActiveTab('done')
    } catch (err) {
      await haptics.error()
      showToast(toDisplayableApiError(err, 'No se pudo resolver la tarea').message)
    } finally {
      setResolvingBusy(false)
    }
  }

  const counts = useMemo(
    () => ({
      pending: incidents.filter((i) =>
        [IncidentStatus.Open, IncidentStatus.Acknowledged].includes(
          i.status
        )
      ).length,
      in_progress: incidents.filter((i) => i.status === IncidentStatus.InProgress).length,
      done: incidents.filter((i) =>
        [IncidentStatus.Resolved, IncidentStatus.Closed].includes(i.status)
      ).length
    }),
    [incidents]
  )

  const filteredTasks = useMemo(() => {
    if (activeTab === 'pending') {
      return incidents.filter((i) =>
        [IncidentStatus.Open, IncidentStatus.Acknowledged].includes(
          i.status
        )
      )
    }
    if (activeTab === 'in_progress') {
      return incidents.filter((i) => i.status === IncidentStatus.InProgress)
    }
    return incidents.filter((i) =>
      [IncidentStatus.Resolved, IncidentStatus.Closed].includes(i.status)
    )
  }, [incidents, activeTab])

  const roleLabel = getRoleDisplayTitle(user?.role)

  return (
    <View style={styles.root}>
      <CondominiumHeaderBar
        title="Mis Tareas de Hoy"
        subtitle={`${roleLabel} · ${user?.firstName || ''}`}
      />

      {feedback ? (
        <View style={styles.toastBanner}>
          <CheckCircle2 size={18} color="#ffffff" />
          <Text style={styles.toastText}>{feedback}</Text>
        </View>
      ) : null}

      {/* PESTAÑAS SIMPLES: PENDIENTES / EN CURSO / LISTAS */}
      <View style={styles.tabsBar}>
        {[
          { id: 'pending' as FieldTab, label: `Pendientes (${counts.pending})` },
          { id: 'in_progress' as FieldTab, label: `En curso (${counts.in_progress})` },
          { id: 'done' as FieldTab, label: `Listas (${counts.done})` }
        ].map((tab) => {
          const active = activeTab === tab.id
          return (
            <Pressable
              key={tab.id}
              testID={`field-tab-${tab.id}`}
              onPress={() => {
                haptics.light()
                setActiveTab(tab.id)
              }}
              style={[styles.tabBtn, active && styles.tabBtnActive]}
            >
              <Text style={[styles.tabBtnText, active && styles.tabBtnTextActive]}>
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
              loadTasks()
            }}
          />
        }
        showsVerticalScrollIndicator={false}
      >
        {loading ? (
          <CardSkeletonList count={3} />
        ) : filteredTasks.length === 0 ? (
          <EmptyState
            icon={<Wrench size={32} color={colors.brand[600]} />}
            title={
              activeTab === 'pending'
                ? 'Todo al día, sin tareas pendientes'
                : activeTab === 'in_progress'
                  ? 'No tienes tareas en curso'
                  : 'Aún no hay tareas concluidas'
            }
            description="Desliza hacia abajo para actualizar tu bandeja de órdenes de campo."
          />
        ) : (
          filteredTasks.map((task) => {
            const detail = detailsMap[task.id]
            const firstAttachmentUrl = detail?.attachments?.[0]?.fileUrl
            const photoUrl = resolveMediaUrl(firstAttachmentUrl, apiBaseUrl)
            const locationText =
              task.location ||
              (task.unitNumber ? `Depto ${task.unitNumber}` : 'Área común del condominio')
            const isDone = [IncidentStatus.Resolved, IncidentStatus.Closed].includes(
              task.status
            )
            const isInProgress = task.status === IncidentStatus.InProgress

            return (
              <View key={task.id} testID={`field-task-card-${task.id}`} style={styles.taskCard}>
                {photoUrl ? (
                  <Image source={{ uri: photoUrl }} style={styles.taskPhoto} />
                ) : null}

                <View style={styles.taskBody}>
                  <View style={styles.badgesRow}>
                    <StatusBadge
                      label={`Prioridad ${incidentPriorityNames[task.priority]}`}
                      tone={priorityTone(task.priority)}
                      size="sm"
                    />
                    <StatusBadge
                      label={incidentStatusNames[task.status]}
                      tone={isDone ? 'success' : isInProgress ? 'info' : 'warning'}
                      size="sm"
                    />
                  </View>

                  <Text style={styles.taskTitle}>{task.title}</Text>
                  {task.description ? (
                    <Text style={styles.taskDesc}>{task.description}</Text>
                  ) : null}

                  <View style={styles.locationRow}>
                    <MapPin size={16} color={colors.brand[600]} />
                    <Text style={styles.locationText}>{locationText}</Text>
                  </View>

                  {!isDone ? (
                    <View style={styles.actionsCol}>
                      {!isInProgress ? (
                        <BigButton
                          testID={`start-work-${task.id}`}
                          label="Iniciar trabajo"
                          variant="primary"
                          loading={processingId === task.id}
                          icon={<Play size={20} color="#ffffff" />}
                          onPress={() => handleStartWork(task)}
                        />
                      ) : null}

                      <BigButton
                        testID={`mark-resolved-${task.id}`}
                        label="Marcar como resuelto"
                        sublabel="Tomar foto de evidencia y nota breve"
                        variant="success"
                        icon={<CheckCircle2 size={20} color="#ffffff" />}
                        onPress={() => {
                          setResolvingTask(task)
                          setEvidencePhoto(null)
                          setResolutionNote('')
                        }}
                      />
                    </View>
                  ) : null}
                </View>
              </View>
            )
          })
        )}
      </ScrollView>

      {/* BOTTOM SHEET: MARCAR COMO RESUELTO CON CÁMARA Y NOTA BREVE */}
      <BottomSheet
        visible={!!resolvingTask}
        title="Marcar como resuelto"
        subtitle={resolvingTask?.title || ''}
        onClose={() => setResolvingTask(null)}
      >
        <Text style={styles.sheetLabel}>1. Evidencia fotográfica del trabajo</Text>
        <View style={styles.photoPickerRow}>
          <Pressable onPress={() => pickEvidencePhoto(true)} style={styles.photoBtn}>
            <Camera size={22} color={colors.brand[600]} />
            <Text style={styles.photoBtnText}>Abrir Cámara</Text>
          </Pressable>
          <Pressable onPress={() => pickEvidencePhoto(false)} style={styles.photoBtn}>
            <ImageIcon size={22} color={colors.brand[600]} />
            <Text style={styles.photoBtnText}>Elegir Foto</Text>
          </Pressable>
        </View>

        {evidencePhoto?.uri ? (
          <Image source={{ uri: evidencePhoto.uri }} style={styles.evidencePreview} />
        ) : null}

        <Text style={styles.sheetLabel}>2. Nota breve de cierre *</Text>
        <TextInput
          testID="resolve-task-note-input"
          value={resolutionNote}
          onChangeText={setResolutionNote}
          placeholder="Ej. Se reemplazó empaque y quedó funcionando sin fugas."
          placeholderTextColor={colors.text.muted}
          multiline
          style={styles.noteInput}
        />

        <BigButton
          testID="confirm-resolve-task-button"
          label="Confirmar Trabajo Resuelto"
          variant="success"
          tactical
          loading={resolvingBusy}
          icon={<CheckCircle2 size={22} color="#ffffff" />}
          onPress={handleConfirmResolve}
        />
      </BottomSheet>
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
  tabsBar: {
    flexDirection: 'row',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    backgroundColor: colors.surface.card,
    borderBottomWidth: 1,
    borderBottomColor: colors.surface.border,
    gap: spacing.xs
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: radius.lg,
    backgroundColor: colors.surface.elevated,
    alignItems: 'center'
  },
  tabBtnActive: {
    backgroundColor: colors.brand[600]
  },
  tabBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: colors.text.secondary
  },
  tabBtnTextActive: {
    color: '#ffffff'
  },
  content: {
    padding: spacing.xl,
    paddingBottom: 120,
    gap: spacing.md
  },
  taskCard: {
    backgroundColor: colors.surface.card,
    borderRadius: radius.xl,
    borderWidth: 1.5,
    borderColor: colors.surface.border,
    overflow: 'hidden',
    shadowColor: '#0f172a',
    shadowOpacity: 0.05,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2
  },
  taskPhoto: {
    width: '100%',
    height: 175,
    backgroundColor: colors.surface.elevated
  },
  taskBody: {
    padding: spacing.lg,
    gap: spacing.sm
  },
  badgesRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.xs
  },
  taskTitle: {
    fontSize: 18,
    fontWeight: '900',
    color: colors.text.primary
  },
  taskDesc: {
    fontSize: 14,
    color: colors.text.secondary,
    lineHeight: 20
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.surface.elevated,
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
    borderRadius: radius.md,
    alignSelf: 'flex-start'
  },
  locationText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.text.primary
  },
  actionsCol: {
    gap: spacing.sm,
    marginTop: spacing.xs
  },
  sheetLabel: {
    fontSize: 15,
    fontWeight: '800',
    color: colors.text.primary
  },
  photoPickerRow: {
    flexDirection: 'row',
    gap: spacing.sm
  },
  photoBtn: {
    flex: 1,
    minHeight: 56,
    borderRadius: radius.lg,
    backgroundColor: colors.brand[50],
    borderWidth: 1.5,
    borderColor: colors.brand[200],
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs
  },
  photoBtnText: {
    fontSize: 14,
    fontWeight: '800',
    color: colors.brand[700]
  },
  evidencePreview: {
    width: '100%',
    height: 160,
    borderRadius: radius.lg
  },
  noteInput: {
    backgroundColor: colors.surface.background,
    borderWidth: 1.5,
    borderColor: colors.surface.border,
    borderRadius: radius.lg,
    padding: spacing.md,
    minHeight: 88,
    fontSize: 15,
    color: colors.text.primary,
    textAlignVertical: 'top'
  }
})
}
