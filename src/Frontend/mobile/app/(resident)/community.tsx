import React, { useCallback, useEffect, useState } from 'react'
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
import { useLocalSearchParams } from 'expo-router'
import * as ImagePicker from 'expo-image-picker'
import {
  Trees,
  Wrench,
  Package,
  Bell,
  Car,
  Camera,
  Image as ImageIcon,
  Plus,
  CheckCircle2,
  Droplets,
  Zap,
  Sparkles,
  ShieldAlert
} from 'lucide-react-native'
import {
  AnnouncementDto,
  AreaReservationDto,
  CommonAreaListDto,
  commonAreaService,
  communicationsService,
  IncidentListDto,
  IncidentPriority,
  incidentService,
  IncidentType,
  PackageDto,
  packageService,
  ParkingSpotDto,
  parkingService,
  PollDto,
  PollStatus,
  residentService,
  toDisplayableApiError,
  UploadableFile,
  VehicleDto,
  VisitListDto,
  visitService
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
import { resolveMediaUrl } from '../../src/config/env'
import { radius, spacing, useThemeColors, type AppColors } from '../../src/theme/tokens'
import { haptics } from '../../src/lib/haptics'

type CommunitySection = 'areas' | 'incidents' | 'packages' | 'announcements' | 'vehicles'

const INCIDENT_VISUAL_CATEGORIES: {
  type: IncidentType
  label: string
  color: string
  bg: string
}[] = [
  { type: IncidentType.Plumbing, label: 'Plomería', color: '#0284c7', bg: '#e0f2fe' },
  { type: IncidentType.Electrical, label: 'Electricidad', color: '#d97706', bg: '#fef3c7' },
  { type: IncidentType.CommonArea, label: 'Limpieza / Área', color: '#16a34a', bg: '#dcfce7' },
  { type: IncidentType.Security, label: 'Seguridad', color: '#dc2626', bg: '#fee2e2' },
  { type: IncidentType.Other, label: 'Otro', color: '#475569', bg: '#f1f5f9' }
]

export default function ResidentCommunityScreen() {
  const colors = useThemeColors()
  const styles = React.useMemo(() => createStyles(colors), [colors])

  const params = useLocalSearchParams<{ section?: string; openNew?: string }>()
  const { user, residentInfo, activeCondominiumId, apiBaseUrl } = useAuthStore()

  const [section, setSection] = useState<CommunitySection>('areas')
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)

  const [residentId, setResidentId] = useState('')
  const [unitId, setUnitId] = useState(residentInfo?.unitId || '')
  const [unitNumber, setUnitNumber] = useState(residentInfo?.unitNumber || '')
  const [condominiumId, setCondominiumId] = useState(
    residentInfo?.condominiumId || activeCondominiumId || ''
  )

  // Data states
  const [areas, setAreas] = useState<CommonAreaListDto[]>([])
  const [myAreaReservations, setMyAreaReservations] = useState<AreaReservationDto[]>([])
  const [incidents, setIncidents] = useState<IncidentListDto[]>([])
  const [packages, setPackages] = useState<PackageDto[]>([])
  const [announcements, setAnnouncements] = useState<AnnouncementDto[]>([])
  const [polls, setPolls] = useState<PollDto[]>([])
  const [vehicles, setVehicles] = useState<VehicleDto[]>([])
  const [spots, setSpots] = useState<ParkingSpotDto[]>([])
  const [unitVisits, setUnitVisits] = useState<VisitListDto[]>([])

  // Reserve Area Sheet
  const [selectedArea, setSelectedArea] = useState<CommonAreaListDto | null>(null)
  const [resDatePreset, setResDatePreset] = useState<'tomorrow' | 'saturday' | 'sunday'>('saturday')
  const [resStartTime, setResStartTime] = useState('12:00')
  const [resEndTime, setResEndTime] = useState('16:00')
  const [resPurpose, setResPurpose] = useState('')
  const [resSubmitting, setResSubmitting] = useState(false)

  // 3-Step Incident Sheet
  const [incidentSheetOpen, setIncidentSheetOpen] = useState(false)
  const [incidentPhoto, setIncidentPhoto] = useState<UploadableFile | null>(null)
  const [incidentCategory, setIncidentCategory] = useState<IncidentType>(IncidentType.Plumbing)
  const [incidentPriority, setIncidentPriority] = useState<IncidentPriority>(
    IncidentPriority.Medium
  )
  const [incidentNote, setIncidentNote] = useState('')
  const [incidentSubmitting, setIncidentSubmitting] = useState(false)

  // Vehicle Sheet
  const [vehicleSheetOpen, setVehicleSheetOpen] = useState(false)
  const [plate, setPlate] = useState('')
  const [brand, setBrand] = useState('')
  const [color, setColor] = useState('')
  const [spotCode, setSpotCode] = useState('')
  const [vehicleSubmitting, setVehicleSubmitting] = useState(false)

  const [feedbackBanner, setFeedbackBanner] = useState<string | null>(null)

  useEffect(() => {
    if (
      params.section &&
      ['areas', 'incidents', 'packages', 'announcements', 'vehicles'].includes(params.section)
    ) {
      setSection(params.section as CommunitySection)
    }
    if (params.openNew === '1' && params.section === 'incidents') {
      setIncidentSheetOpen(true)
    }
  }, [params.section, params.openNew])

  const loadAll = useCallback(async () => {
    if (!user?.id) {
      setLoading(false)
      return
    }
    try {
      const resident = residentInfo || (await residentService.getResidentInfo(user.id))
      const uId = resident?.unitId || ''
      const cId = resident?.condominiumId || activeCondominiumId || user.condominiumId || ''
      const rId = resident?.id || ''

      setResidentId(rId)
      setUnitId(uId)
      setUnitNumber(resident?.unitNumber || '')
      setCondominiumId(cId)

      const [
        areasRes,
        myRes,
        myInc,
        pkgs,
        anns,
        pollsRes,
        vehList,
        spotList,
        visList
      ] = await Promise.all([
        cId ? commonAreaService.getByCondominium(cId, false).catch(() => []) : [],
        commonAreaService.getMyReservations(user.id).catch(() => []),
        incidentService.getMyIncidents(user.id).catch(() => []),
        uId ? packageService.getByUnit(uId).catch(() => []) : [],
        cId
          ? communicationsService
              .getAnnouncements(cId, { isPublished: true })
              .then((r) => r.items || [])
              .catch(() => [])
          : [],
        cId
          ? communicationsService
              .getPolls(cId, { status: PollStatus.Active })
              .then((r) => r.items || [])
              .catch(() => [])
          : [],
        uId ? parkingService.getUnitVehicles(uId).catch(() => []) : [],
        cId ? parkingService.getSpots(cId).catch(() => []) : [],
        uId ? visitService.getByUnit(uId).catch(() => []) : []
      ])

      setAreas(areasRes)
      setMyAreaReservations(myRes)
      setIncidents(myInc)
      setPackages(pkgs)
      setAnnouncements(anns)
      setPolls(pollsRes)
      setVehicles(vehList)
      setSpots(spotList.filter((s) => !s.residentId || s.residentId === rId))
      setUnitVisits(visList)
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [user?.id, user?.condominiumId, residentInfo, activeCondominiumId])

  useEffect(() => {
    loadAll()
  }, [loadAll])

  const showToast = (msg: string) => {
    setFeedbackBanner(msg)
    setTimeout(() => setFeedbackBanner(null), 3500)
  }

  const computeReservationDate = (preset: 'tomorrow' | 'saturday' | 'sunday'): string => {
    const d = new Date()
    if (preset === 'tomorrow') {
      d.setDate(d.getDate() + 1)
    } else if (preset === 'saturday') {
      const diff = (6 - d.getDay() + 7) % 7 || 7
      d.setDate(d.getDate() + diff)
    } else {
      const diff = (7 - d.getDay()) % 7 || 7
      d.setDate(d.getDate() + diff)
    }
    return d.toISOString().split('T')[0]
  }

  const handleRequestReservation = async () => {
    if (!selectedArea || !condominiumId || !unitId) return
    setResSubmitting(true)
    try {
      await commonAreaService.requestReservation({
        condominiumId,
        commonAreaId: selectedArea.id,
        unitId,
        reservationDate: computeReservationDate(resDatePreset),
        startTime: resStartTime,
        endTime: resEndTime,
        purpose: resPurpose.trim() || 'Uso familiar de residente'
      })
      haptics.success()
      setSelectedArea(null)
      setResPurpose('')
      showToast('Reservación enviada para aprobación')
      await loadAll()
    } catch (err) {
      showToast(toDisplayableApiError(err, 'No se pudo solicitar la reservación').message)
    } finally {
      setResSubmitting(false)
    }
  }

  const pickIncidentPhoto = async (fromCamera: boolean) => {
    try {
      const res = fromCamera
        ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.8 })
        : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 })
      if (!res.canceled && res.assets[0]) {
        const asset = res.assets[0]
        setIncidentPhoto({
          uri: asset.uri,
          name: asset.fileName || `falla-${Date.now()}.jpg`,
          type: asset.mimeType || 'image/jpeg',
          size: asset.fileSize
        })
      }
    } catch {
      // Ignore camera error
    }
  }

  const handleCreateIncident = async () => {
    if (!incidentNote.trim()) {
      showToast('Escribe una nota corta sobre la falla')
      return
    }
    if (!user?.id || !condominiumId) return

    setIncidentSubmitting(true)
    try {
      let uploadedPhotoUrl: string | null = null
      if (incidentPhoto) {
        if (Platform.OS === 'web' && incidentPhoto.uri) {
          const blob = await fetch(incidentPhoto.uri).then((r) => r.blob())
          uploadedPhotoUrl = await incidentService.uploadPhoto(blob)
        } else {
          uploadedPhotoUrl = await incidentService.uploadPhoto(incidentPhoto)
        }
      }

      const catObj = INCIDENT_VISUAL_CATEGORIES.find((c) => c.type === incidentCategory)
      const shortTitle = `${catObj?.label || 'Reporte'}: ${incidentNote.trim().slice(0, 45)}`

      await incidentService.create({
        condominiumId,
        reportedById: user.id,
        unitId: unitId || null,
        title: shortTitle,
        description: incidentNote.trim(),
        type: incidentCategory,
        priority: incidentPriority,
        location: unitNumber ? `Depto ${unitNumber}` : 'Área común',
        photoUrl: uploadedPhotoUrl
      })

      haptics.success()
      setIncidentSheetOpen(false)
      setIncidentPhoto(null)
      setIncidentNote('')
      showToast('Incidencia reportada exitosamente')
      await loadAll()
    } catch (err) {
      showToast(toDisplayableApiError(err, 'Error al reportar la falla').message)
    } finally {
      setIncidentSubmitting(false)
    }
  }

  const handleVotePoll = async (pollId: string, optionId: string) => {
    if (!unitId) return
    try {
      await communicationsService.castVote(pollId, {
        optionId,
        unitId,
        residentId: residentId || null
      })
      haptics.success()
      showToast('Voto registrado para tu unidad')
      await loadAll()
    } catch (err) {
      showToast(toDisplayableApiError(err, 'No se pudo registrar el voto').message)
    }
  }

  const handleCreateVehicle = async () => {
    if (!plate.trim() || !brand.trim() || !condominiumId || !unitId) return
    setVehicleSubmitting(true)
    try {
      await parkingService.createVehicle({
        condominiumId,
        unitId,
        residentId: residentId || undefined,
        plate: plate.trim().toUpperCase(),
        brand: brand.trim(),
        color: color.trim() || undefined,
        spotCode: spotCode || undefined
      })
      haptics.success()
      setVehicleSheetOpen(false)
      setPlate('')
      setBrand('')
      setColor('')
      setSpotCode('')
      showToast('Vehículo registrado en tu unidad')
      await loadAll()
    } catch (err) {
      showToast(toDisplayableApiError(err, 'No se pudo registrar el vehículo').message)
    } finally {
      setVehicleSubmitting(false)
    }
  }

  return (
    <View style={styles.root}>
      <CondominiumHeaderBar
        title="Comunidad y Servicios"
        subtitle="Áreas comunes, fallas, paquetes, avisos y vehículos"
      />

      {feedbackBanner ? (
        <View style={styles.toastBanner}>
          <CheckCircle2 size={16} color="#ffffff" />
          <Text style={styles.toastText}>{feedbackBanner}</Text>
        </View>
      ) : null}

      {/* SUB-NAVIGATION PILLS */}
      <View style={styles.tabsWrap}>
        <View style={styles.tabsScroll}>
          {[
            { id: 'areas' as const, label: 'Áreas Comunes', icon: Trees },
            { id: 'incidents' as const, label: 'Reportar Falla', icon: Wrench },
            { id: 'packages' as const, label: 'Paquetes', icon: Package },
            { id: 'announcements' as const, label: 'Avisos y Votos', icon: Bell },
            { id: 'vehicles' as const, label: 'Vehículos', icon: Car }
          ].map((item) => {
            const Icon = item.icon
            const active = section === item.id
            return (
              <Pressable
                key={item.id}
                testID={`community-tab-${item.id}`}
                onPress={() => {
                  haptics.light()
                  setSection(item.id)
                }}
                style={[styles.tabPill, active && styles.tabPillActive]}
              >
                <Icon size={16} color={active ? '#ffffff' : colors.text.secondary} />
                <Text style={[styles.tabPillText, active && styles.tabPillTextActive]} numberOfLines={1}>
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
              loadAll()
            }}
          />
        }
        showsVerticalScrollIndicator={false}
      >
        {loading ? (
          <CardSkeletonList count={3} />
        ) : section === 'areas' ? (
          <>
            {areas.length === 0 ? (
              <EmptyState
                icon={<Trees size={32} color={colors.brand[600]} />}
                title="Sin áreas comunes activas"
                description="Cuando administración publique áreas comunes podrás reservarlas aquí."
              />
            ) : (
              areas.map((area) => {
                let imageUrls: string[] = []
                try {
                  const parsed = JSON.parse(area.imageUrlsJson || '[]')
                  if (Array.isArray(parsed)) {
                    imageUrls = parsed.filter((u): u is string => typeof u === 'string')
                  }
                } catch {
                  imageUrls = []
                }

                const areaReservations = myAreaReservations.filter(
                  (r) => r.commonAreaId === area.id
                )

                return (
                  <ActionCard
                    key={area.id}
                    title={area.name}
                    subtitle={area.description || area.typeName}
                    meta={area.level ? `Nivel: ${area.level}` : area.typeName}
                    badgeLabel="Disponible"
                    badgeTone="success"
                    icon={<Trees size={22} color={colors.success.solid} />}
                    actionLabel="Reservar esta área"
                    actionTestID="community-reserve-button"
                    onActionPress={() => setSelectedArea(area)}
                  >
                    {imageUrls.length > 0 ? (
                      <ScrollView
                        horizontal
                        style={styles.galleryScroll}
                        showsHorizontalScrollIndicator={false}
                        contentContainerStyle={styles.galleryRow}
                      >
                        {imageUrls.map((url, idx) => {
                          const resolved = resolveMediaUrl(url, apiBaseUrl)
                          return resolved ? (
                            <Image
                              key={idx}
                              source={{ uri: resolved }}
                              style={styles.galleryImage}
                            />
                          ) : null
                        })}
                      </ScrollView>
                    ) : null}

                    {areaReservations.length > 0 ? (
                      <View style={styles.myResBox}>
                        {areaReservations.map((r) => (
                          <View key={r.id} style={styles.myResItem}>
                            <Text style={styles.myResText}>
                              Tu solicitud:{' '}
                              {new Date(r.reservationDate).toLocaleDateString('es-MX')} (
                              {r.startTime} - {r.endTime})
                            </Text>
                            <StatusBadge
                              label={r.statusName}
                              tone={r.status === 1 ? 'success' : 'warning'}
                              size="sm"
                            />
                          </View>
                        ))}
                      </View>
                    ) : null}
                  </ActionCard>
                )
              })
            )}
          </>
        ) : section === 'incidents' ? (
          <>
            <BigButton
              testID="open-new-incident-sheet-button"
              label="Reportar Falla en 3 Pasos"
              sublabel="1. Foto · 2. Categoría visual · 3. Nota corta"
              icon={<Plus size={20} color="#ffffff" />}
              onPress={() => setIncidentSheetOpen(true)}
            />

            {incidents.length === 0 ? (
              <EmptyState
                icon={<Wrench size={32} color={colors.brand[600]} />}
                title="Todo funciona bien"
                description="No tienes reportes de mantenimiento o fallas abiertos."
              />
            ) : (
              incidents.map((inc) => (
                <ActionCard
                  key={inc.id}
                  title={inc.title}
                  subtitle={inc.description || inc.typeName}
                  meta={`${inc.typeName} · Prioridad ${inc.priorityName}${
                    inc.assignedToName ? ` · Atiende: ${inc.assignedToName}` : ''
                  }`}
                  badgeLabel={inc.statusName}
                  badgeTone={inc.status >= 3 ? 'success' : 'warning'}
                  icon={<Wrench size={22} color={colors.warning.solid} />}
                />
              ))
            )}
          </>
        ) : section === 'packages' ? (
          <>
            {packages.length === 0 ? (
              <EmptyState
                icon={<Package size={32} color={colors.brand[600]} />}
                title="Sin paquetes pendientes en caseta"
                description="Te avisaremos en cuanto vigilancia reciba un paquete para tu departamento."
              />
            ) : (
              packages.map((pkg) => (
                <ActionCard
                  key={pkg.id}
                  title={pkg.carrier}
                  subtitle={pkg.description}
                  meta={`Recibido: ${new Date(pkg.receivedAt).toLocaleString('es-MX', {
                    day: 'numeric',
                    month: 'short',
                    hour: '2-digit',
                    minute: '2-digit'
                  })}`}
                  badgeLabel={pkg.statusName}
                  badgeTone="info"
                  icon={<Package size={22} color="#9333ea" />}
                />
              ))
            )}
          </>
        ) : section === 'announcements' ? (
          <>
            {polls.length > 0 ? (
              <View style={styles.subSection}>
                <Text style={styles.sectionHeader}>Encuestas Activas (Voto por Unidad)</Text>
                {polls.map((poll) => (
                  <ActionCard
                    key={poll.id}
                    title={poll.title}
                    subtitle={poll.description}
                    meta={`${poll.totalVotes} voto(s) · Participación ${(
                      poll.participationPercentage ?? 0
                    ).toFixed(0)}%`}
                    badgeLabel={poll.hasVoted ? 'Votado' : 'Activa'}
                    badgeTone={poll.hasVoted ? 'success' : 'info'}
                  >
                    <View style={styles.pollOptionsList}>
                      {poll.options.map((opt) => (
                        <Pressable
                          key={opt.id}
                          disabled={poll.hasVoted}
                          onPress={() => handleVotePoll(poll.id, opt.id)}
                          style={[
                            styles.pollOptionBtn,
                            poll.votedOptionIds?.includes(opt.id) && styles.pollOptionVoted
                          ]}
                        >
                          <Text style={styles.pollOptionText}>{opt.text}</Text>
                          <Text style={styles.pollOptionPct}>
                            {(opt.percentage ?? 0).toFixed(0)}%
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  </ActionCard>
                ))}
              </View>
            ) : null}

            <Text style={styles.sectionHeader}>Avisos del Condominio</Text>
            {announcements.length === 0 ? (
              <EmptyState
                icon={<Bell size={32} color={colors.brand[600]} />}
                title="Sin avisos publicados"
                description="La administración aún no ha publicado avisos nuevos."
              />
            ) : (
              announcements.map((ann) => (
                <ActionCard
                  key={ann.id}
                  title={ann.title}
                  subtitle={ann.content}
                  meta={`${ann.typeName} · ${new Date(ann.createdAt).toLocaleDateString('es-MX')}`}
                  badgeLabel={ann.priorityName}
                  badgeTone={ann.priority >= 2 ? 'danger' : 'info'}
                  icon={<Bell size={20} color={colors.brand[600]} />}
                  onPress={async () => {
                    if (!ann.isRead && unitId && user?.id) {
                      await communicationsService
                        .markAnnouncementAsRead(ann.id, unitId, user.id)
                        .catch(() => {})
                    }
                  }}
                />
              ))
            )}
          </>
        ) : (
          /* VEHICLES SECTION */
          <>
            <BigButton
              testID="open-new-vehicle-sheet-button"
              label="Registrar Vehículo de mi Unidad"
              sublabel="Enlaza tu placa con tu departamento y cajón"
              icon={<Plus size={20} color="#ffffff" />}
              onPress={() => setVehicleSheetOpen(true)}
            />

            {vehicles.length === 0 ? (
              <EmptyState
                icon={<Car size={32} color={colors.brand[600]} />}
                title="Sin vehículos registrados"
                description="Registra la placa de tu auto para agilizar accesos y visitas."
              />
            ) : (
              vehicles.map((veh) => {
                const visitsWithPlate = unitVisits.filter(
                  (v) =>
                    v.vehiclePlate?.trim().toUpperCase() === veh.plate.trim().toUpperCase()
                )
                return (
                  <ActionCard
                    key={veh.id}
                    title={`${veh.plate} · ${veh.brand}`}
                    subtitle={veh.color ? `Color: ${veh.color}` : 'Vehículo residente'}
                    meta={`${
                      veh.spotCode ? `Cajón asignado: ${veh.spotCode}` : 'Sin cajón asignado'
                    } · ${visitsWithPlate.length} visita(s) con esta placa`}
                    badgeLabel={veh.spotCode || 'Residente'}
                    badgeTone="info"
                    icon={<Car size={22} color={colors.brand[600]} />}
                  />
                )
              })
            )}
          </>
        )}
      </ScrollView>

      {/* SHEET: RESERVAR ÁREA COMÚN */}
      <BottomSheet
        visible={!!selectedArea}
        title={`Reservar ${selectedArea?.name || 'Área'}`}
        subtitle="Tu solicitud será enviada a la administración"
        onClose={() => setSelectedArea(null)}
      >
        <Text style={styles.label}>¿Qué día deseas reservar?</Text>
        <View style={styles.chipsRow}>
          {[
            { id: 'tomorrow' as const, label: 'Mañana' },
            { id: 'saturday' as const, label: 'Próximo Sábado' },
            { id: 'sunday' as const, label: 'Próximo Domingo' }
          ].map((c) => {
            const active = resDatePreset === c.id
            return (
              <Pressable
                key={c.id}
                onPress={() => setResDatePreset(c.id)}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>
                  {c.label}
                </Text>
              </Pressable>
            )
          })}
        </View>

        <View style={styles.timeRow}>
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={styles.label}>Hora inicio</Text>
            <TextInput
              value={resStartTime}
              onChangeText={setResStartTime}
              style={styles.input}
              placeholder="12:00"
            />
          </View>
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={styles.label}>Hora fin</Text>
            <TextInput
              value={resEndTime}
              onChangeText={setResEndTime}
              style={styles.input}
              placeholder="16:00"
            />
          </View>
        </View>

        <Text style={styles.label}>Motivo o evento</Text>
        <TextInput
          value={resPurpose}
          onChangeText={setResPurpose}
          placeholder="Ej. Reunión familiar"
          placeholderTextColor={colors.text.muted}
          style={styles.input}
        />

        <BigButton
          label="Solicitar Reservación"
          loading={resSubmitting}
          onPress={handleRequestReservation}
        />
      </BottomSheet>

      {/* SHEET: REPORTAR INCIDENCIA EN 3 PASOS */}
      <BottomSheet
        visible={incidentSheetOpen}
        title="Reportar Falla en 3 Pasos"
        subtitle="1. Foto · 2. Categoría · 3. Nota corta"
        onClose={() => setIncidentSheetOpen(false)}
      >
        <Text style={styles.label}>Paso 1: Toma o elige una foto (opcional)</Text>
        <View style={styles.photoButtonsRow}>
          <Pressable onPress={() => pickIncidentPhoto(true)} style={styles.photoPickerBtn}>
            <Camera size={20} color={colors.brand[600]} />
            <Text style={styles.photoPickerText}>Cámara</Text>
          </Pressable>
          <Pressable onPress={() => pickIncidentPhoto(false)} style={styles.photoPickerBtn}>
            <ImageIcon size={20} color={colors.brand[600]} />
            <Text style={styles.photoPickerText}>Galería</Text>
          </Pressable>
        </View>
        {incidentPhoto?.uri ? (
          <Image source={{ uri: incidentPhoto.uri }} style={styles.incidentPreview} />
        ) : null}

        <Text style={styles.label}>Paso 2: Elige la categoría</Text>
        <View style={styles.categoryGrid}>
          {INCIDENT_VISUAL_CATEGORIES.map((cat) => {
            const active = incidentCategory === cat.type
            return (
              <Pressable
                key={cat.type}
                onPress={() => {
                  haptics.light()
                  setIncidentCategory(cat.type)
                }}
                style={[
                  styles.categoryTile,
                  { backgroundColor: active ? colors.brand[600] : cat.bg }
                ]}
              >
                {cat.type === IncidentType.Plumbing ? (
                  <Droplets size={22} color={active ? '#fff' : cat.color} />
                ) : cat.type === IncidentType.Electrical ? (
                  <Zap size={22} color={active ? '#fff' : cat.color} />
                ) : cat.type === IncidentType.CommonArea ? (
                  <Sparkles size={22} color={active ? '#fff' : cat.color} />
                ) : cat.type === IncidentType.Security ? (
                  <ShieldAlert size={22} color={active ? '#fff' : cat.color} />
                ) : (
                  <Wrench size={22} color={active ? '#fff' : cat.color} />
                )}
                <Text
                  style={[
                    styles.categoryTileText,
                    { color: active ? '#ffffff' : colors.text.primary }
                  ]}
                >
                  {cat.label}
                </Text>
              </Pressable>
            )
          })}
        </View>

        <Text style={styles.label}>Prioridad</Text>
        <View style={styles.chipsRow}>
          {[
            { id: IncidentPriority.Low, label: 'Baja' },
            { id: IncidentPriority.Medium, label: 'Media' },
            { id: IncidentPriority.High, label: 'Alta' },
            { id: IncidentPriority.Urgent, label: 'Urgente' }
          ].map((p) => {
            const active = incidentPriority === p.id
            return (
              <Pressable
                key={p.id}
                onPress={() => setIncidentPriority(p.id)}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>
                  {p.label}
                </Text>
              </Pressable>
            )
          })}
        </View>

        <Text style={styles.label}>Paso 3: Nota corta *</Text>
        <TextInput
          testID="incident-note-input"
          value={incidentNote}
          onChangeText={setIncidentNote}
          placeholder="Describe brevemente qué ocurre y dónde…"
          placeholderTextColor={colors.text.muted}
          multiline
          style={[styles.input, { minHeight: 84, textAlignVertical: 'top', paddingTop: 12 }]}
        />

        <BigButton
          testID="submit-incident-button"
          label="Enviar Reporte"
          loading={incidentSubmitting}
          onPress={handleCreateIncident}
        />
      </BottomSheet>

      {/* SHEET: REGISTRAR VEHÍCULO */}
      <BottomSheet
        visible={vehicleSheetOpen}
        title="Registrar Vehículo"
        subtitle={unitNumber ? `Depto ${unitNumber}` : 'Mi Unidad'}
        onClose={() => setVehicleSheetOpen(false)}
      >
        <Text style={styles.label}>Placa *</Text>
        <TextInput
          testID="vehicle-plate-input"
          value={plate}
          onChangeText={(t) => setPlate(t.toUpperCase())}
          autoCapitalize="characters"
          placeholder="ABC-123-D"
          placeholderTextColor={colors.text.muted}
          style={styles.input}
        />

        <Text style={styles.label}>Marca / Modelo *</Text>
        <TextInput
          testID="vehicle-brand-input"
          value={brand}
          onChangeText={setBrand}
          placeholder="Ej. Toyota Corolla"
          placeholderTextColor={colors.text.muted}
          style={styles.input}
        />

        <Text style={styles.label}>Color</Text>
        <TextInput
          value={color}
          onChangeText={setColor}
          placeholder="Ej. Blanco"
          placeholderTextColor={colors.text.muted}
          style={styles.input}
        />

        {spots.length > 0 ? (
          <>
            <Text style={styles.label}>Cajón de estacionamiento (opcional)</Text>
            <View style={styles.chipsRow}>
              <Pressable
                onPress={() => setSpotCode('')}
                style={[styles.chip, !spotCode && styles.chipActive]}
              >
                <Text style={[styles.chipText, !spotCode && styles.chipTextActive]}>
                  Sin cajón
                </Text>
              </Pressable>
              {spots.map((s) => {
                const active = spotCode === s.code
                return (
                  <Pressable
                    key={s.id}
                    onPress={() => setSpotCode(s.code)}
                    style={[styles.chip, active && styles.chipActive]}
                  >
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>
                      {s.code}
                    </Text>
                  </Pressable>
                )
              })}
            </View>
          </>
        ) : null}

        <BigButton
          testID="submit-vehicle-button"
          label="Guardar Vehículo"
          loading={vehicleSubmitting}
          onPress={handleCreateVehicle}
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
    paddingVertical: spacing.sm
  },
  toastText: { color: '#ffffff', fontSize: 13, fontWeight: '700' },
  tabsWrap: {
    width: '100%',
    backgroundColor: colors.surface.card,
    borderBottomWidth: 1,
    borderBottomColor: colors.surface.border
  },
  tabsScroll: {
    width: '100%',
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    gap: spacing.sm
  },
  tabPill: {
    flexDirection: 'row',
    alignItems: 'center',
    flexGrow: 0,
    flexShrink: 1,
    maxWidth: '100%',
    gap: 6,
    paddingHorizontal: spacing.md,
    paddingVertical: 9,
    borderRadius: radius.full,
    backgroundColor: colors.surface.elevated
  },
  tabPillActive: {
    backgroundColor: colors.brand[600]
  },
  tabPillText: {
    fontSize: 13,
    fontWeight: '700',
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
  galleryScroll: {
    width: '100%',
    maxWidth: '100%'
  },
  galleryRow: {
    gap: spacing.sm,
    paddingVertical: spacing.xs
  },
  galleryImage: {
    width: 140,
    height: 95,
    borderRadius: radius.md,
    backgroundColor: colors.surface.elevated
  },
  myResBox: {
    marginTop: spacing.xs,
    gap: 6,
    paddingTop: spacing.xs,
    borderTopWidth: 1,
    borderTopColor: colors.surface.elevated
  },
  myResItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.xs
  },
  myResText: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.text.secondary,
    flex: 1
  },
  subSection: {
    gap: spacing.md,
    marginBottom: spacing.sm
  },
  sectionHeader: {
    fontSize: 17,
    fontWeight: '800',
    color: colors.text.primary
  },
  pollOptionsList: {
    gap: spacing.xs,
    marginTop: spacing.xs
  },
  pollOptionBtn: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.surface.elevated,
    borderWidth: 1,
    borderColor: colors.surface.border
  },
  pollOptionVoted: {
    borderColor: colors.brand[600],
    backgroundColor: colors.brand[50]
  },
  pollOptionText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.text.primary,
    flex: 1
  },
  pollOptionPct: {
    fontSize: 13,
    fontWeight: '800',
    color: colors.brand[700]
  },
  label: {
    fontSize: 14,
    fontWeight: '800',
    color: colors.text.primary
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm
  },
  chip: {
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
  timeRow: {
    flexDirection: 'row',
    gap: spacing.sm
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
  photoButtonsRow: {
    flexDirection: 'row',
    gap: spacing.sm
  },
  photoPickerBtn: {
    flex: 1,
    minHeight: 52,
    borderRadius: radius.lg,
    backgroundColor: colors.brand[50],
    borderWidth: 1.5,
    borderColor: colors.brand[200],
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs
  },
  photoPickerText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.brand[700]
  },
  incidentPreview: {
    width: '100%',
    height: 150,
    borderRadius: radius.md
  },
  categoryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm
  },
  categoryTile: {
    width: '47%',
    flexGrow: 1,
    padding: spacing.md,
    borderRadius: radius.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm
  },
  categoryTileText: {
    fontSize: 14,
    fontWeight: '800'
  }
})
}
