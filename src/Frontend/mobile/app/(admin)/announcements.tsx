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
import { Megaphone, Send, CheckCircle2, Bell, Zap } from 'lucide-react-native'
import {
  AnnouncementDto,
  AnnouncementPriority,
  announcementPriorityNames,
  AnnouncementType,
  communicationsService,
  condominiumService,
  PERMISSIONS,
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

const QUICK_TEMPLATES = [
  {
    label: 'Corte de Agua / Mantenimiento',
    title: 'Aviso: Mantenimiento en suministro de agua',
    content:
      'Estimados residentes, hoy se realizará revisión técnica en bombas hidroneumáticas. Agradecemos su comprensión.',
    priority: AnnouncementPriority.High,
    type: AnnouncementType.Maintenance
  },
  {
    label: 'Seguridad en Accesos',
    title: 'Recordatorio: Uso de Pase QR para visitantes',
    content:
      'Por seguridad de todos los residentes, recuerda generar el Pase QR de tus visitas desde la app DomusCond.',
    priority: AnnouncementPriority.Normal,
    type: AnnouncementType.Notice
  },
  {
    label: 'Aviso Urgente',
    title: 'Aviso Urgente de Administración',
    content: '',
    priority: AnnouncementPriority.Urgent,
    type: AnnouncementType.Emergency
  }
] as const

export default function AdminAnnouncementsScreen() {
  const colors = useThemeColors()
  const styles = React.useMemo(() => createStyles(colors), [colors])

  const { user, activeCondominiumId, setActiveCondominiumId, hasPermission } = useAuthStore()

  const canCreate = hasPermission(PERMISSIONS.COMMUNICATIONS_CREATE_ANNOUNCEMENTS)
  const canPublish = hasPermission(PERMISSIONS.COMMUNICATIONS_PUBLISH_ANNOUNCEMENTS)

  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [condominiumId, setCondominiumId] = useState(activeCondominiumId || '')
  const [announcements, setAnnouncements] = useState<AnnouncementDto[]>([])

  const [title, setTitle] = useState('')
  const [content, setContent] = useState('')
  const [priority, setPriority] = useState<AnnouncementPriority>(AnnouncementPriority.High)
  const [type, setType] = useState<AnnouncementType>(AnnouncementType.Notice)
  const [submitting, setSubmitting] = useState(false)
  const [feedback, setFeedback] = useState<string | null>(null)
  const [formOpen, setFormOpen] = useState(false)

  const showToast = (msg: string) => {
    setFeedback(msg)
    setTimeout(() => setFeedback(null), 3500)
  }

  const loadAnnouncements = useCallback(async () => {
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

      const res = await communicationsService
        .getAnnouncements(condoId, { pageSize: 15 })
        .catch(() => ({ items: [] as AnnouncementDto[] }))
      setAnnouncements(res.items || [])
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [user?.id, user?.condominiumId, activeCondominiumId, setActiveCondominiumId])

  useEffect(() => {
    loadAnnouncements()
  }, [loadAnnouncements])

  const handlePublishQuickAnnouncement = async () => {
    if (!condominiumId || !title.trim() || !content.trim()) {
      showToast('Completa el título y el mensaje del aviso')
      return
    }
    setSubmitting(true)
    try {
      const createdId = await communicationsService.createAnnouncement({
        condominiumId,
        title: title.trim(),
        content: content.trim(),
        type,
        priority,
        publishImmediately: canPublish
      })

      if (canPublish && createdId) {
        await communicationsService.publishAnnouncement(createdId).catch(() => {})
      }

      await haptics.success()
      setTitle('')
      setContent('')
      setFormOpen(false)
      showToast(
        canPublish
          ? 'Aviso publicado y notificado a los residentes'
          : 'Borrador de aviso creado (requiere permiso de publicación)'
      )
      await loadAnnouncements()
    } catch (err) {
      await haptics.error()
      showToast(toDisplayableApiError(err, 'No se pudo guardar el aviso').message)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <View style={styles.root}>
      <CondominiumHeaderBar
        title="Avisos Rápidos"
        subtitle={
          canPublish
            ? 'Publica un aviso urgente en segundos'
            : 'Redacción de avisos (SubAdmin · Sin publicación directa)'
        }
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
              loadAnnouncements()
            }}
          />
        }
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {canCreate ? (
          <View style={styles.formCard}>
            <Pressable
              testID="toggle-announcement-form"
              accessibilityRole="button"
              onPress={() => setFormOpen((open) => !open)}
              style={styles.formToggle}
            >
              <Text style={styles.cardHeader}>{formOpen ? 'Ocultar formulario' : 'Redactar aviso'}</Text>
              <Text style={styles.templateChipText}>{formOpen ? 'Colapsar' : 'Expandir'}</Text>
            </Pressable>
            {formOpen ? (
              <>
            <Text style={styles.cardHeader}>Plantillas de 1 Toque</Text>
            <ScrollView
              horizontal
              style={styles.boundedRow}
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.templatesRow}
            >
              {QUICK_TEMPLATES.map((tpl) => (
                <Pressable
                  key={tpl.label}
                  onPress={() => {
                    haptics.light()
                    setTitle(tpl.title)
                    if (tpl.content) setContent(tpl.content)
                    setPriority(tpl.priority)
                    setType(tpl.type)
                  }}
                  style={styles.templateChip}
                >
                  <Zap size={14} color={colors.brand[600]} />
                  <Text style={styles.templateChipText}>{tpl.label}</Text>
                </Pressable>
              ))}
            </ScrollView>

            <Text style={styles.label}>Título del Aviso *</Text>
            <TextInput
              testID="admin-announcement-title-input"
              value={title}
              onChangeText={setTitle}
              placeholder="Ej. Mantenimiento de elevador Torre A"
              placeholderTextColor={colors.text.muted}
              style={styles.input}
            />

            <Text style={styles.label}>Prioridad</Text>
            <View style={styles.priorityRow}>
              {[
                AnnouncementPriority.Normal,
                AnnouncementPriority.High,
                AnnouncementPriority.Urgent
              ].map((p) => {
                const active = priority === p
                return (
                  <Pressable
                    key={p}
                    onPress={() => setPriority(p)}
                    style={[styles.priorityChip, active && styles.priorityChipActive]}
                  >
                    <Text
                      style={[
                        styles.priorityChipText,
                        active && styles.priorityChipTextActive
                      ]}
                    >
                      {announcementPriorityNames[p]}
                    </Text>
                  </Pressable>
                )
              })}
            </View>

            <Text style={styles.label}>Mensaje para los Residentes *</Text>
            <TextInput
              testID="admin-announcement-content-input"
              value={content}
              onChangeText={setContent}
              placeholder="Escribe el comunicado claro y breve…"
              placeholderTextColor={colors.text.muted}
              multiline
              style={[styles.input, styles.textarea]}
            />

            <BigButton
              testID="admin-publish-announcement-button"
              label={canPublish ? 'Publicar Aviso Ahora' : 'Guardar Borrador de Aviso'}
              variant="primary"
              loading={submitting}
              icon={<Send size={18} color="#ffffff" />}
              onPress={handlePublishQuickAnnouncement}
            />
              </>
            ) : null}
          </View>
        ) : null}

        <Text style={styles.sectionTitle}>Avisos Recientes</Text>

        {loading ? (
          <CardSkeletonList count={2} />
        ) : announcements.length === 0 ? (
          <EmptyState
            icon={<Megaphone size={32} color={colors.brand[600]} />}
            title="Sin avisos registrados"
            description="Usa la plantilla rápida arriba para comunicar novedades a todo el condominio."
          />
        ) : (
          announcements.map((ann) => (
            <ActionCard
              key={ann.id}
              title={ann.title}
              subtitle={ann.content}
              meta={`${ann.typeName} · ${new Date(ann.createdAt).toLocaleDateString('es-MX')}`}
              badgeLabel={ann.isPublished ? ann.priorityName : 'Borrador'}
              badgeTone={
                !ann.isPublished ? 'neutral' : ann.priority >= 2 ? 'danger' : 'info'
              }
              icon={<Bell size={20} color={colors.brand[600]} />}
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
  formToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 48
  },
  formCard: {
    backgroundColor: colors.surface.card,
    borderRadius: radius.xl,
    padding: spacing.xl,
    borderWidth: 1.5,
    borderColor: colors.surface.border,
    gap: spacing.md
  },
  cardHeader: {
    fontSize: 15,
    fontWeight: '900',
    color: colors.text.primary
  },
  boundedRow: {
    width: '100%',
    maxWidth: '100%'
  },
  templatesRow: {
    gap: spacing.sm
  },
  templateChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.brand[50],
    borderWidth: 1,
    borderColor: colors.brand[200],
    borderRadius: radius.full,
    paddingHorizontal: spacing.md,
    paddingVertical: 8
  },
  templateChipText: {
    fontSize: 12,
    fontWeight: '800',
    color: colors.brand[700]
  },
  label: {
    fontSize: 14,
    fontWeight: '800',
    color: colors.text.primary
  },
  input: {
    backgroundColor: colors.surface.background,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderColor: colors.surface.border,
    paddingHorizontal: spacing.md,
    minHeight: 52,
    fontSize: 15,
    color: colors.text.primary
  },
  textarea: {
    minHeight: 92,
    paddingTop: 12,
    textAlignVertical: 'top'
  },
  priorityRow: {
    flexDirection: 'row',
    gap: spacing.sm
  },
  priorityChip: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: radius.lg,
    backgroundColor: colors.surface.elevated,
    borderWidth: 1,
    borderColor: colors.surface.border,
    alignItems: 'center'
  },
  priorityChipActive: {
    backgroundColor: colors.brand[600],
    borderColor: colors.brand[600]
  },
  priorityChipText: {
    fontSize: 13,
    fontWeight: '800',
    color: colors.text.secondary
  },
  priorityChipTextActive: {
    color: '#ffffff'
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '900',
    color: colors.text.primary,
    marginTop: spacing.xs
  }
})
}
