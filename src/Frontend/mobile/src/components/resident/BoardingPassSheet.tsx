import React, { useEffect, useRef, useState } from 'react'
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View
} from 'react-native'
import QRCode from 'react-native-qrcode-svg'
import ViewShot, { captureRef } from 'react-native-view-shot'
import * as Sharing from 'expo-sharing'
import { X, Share2, ShieldCheck, Calendar, Car, User, Building2 } from 'lucide-react-native'
import {
  VisitAccessPassDto,
  visitService
} from '@novaresidence/shared'
import { BigButton, StatusBadge } from '../ui'
import { radius, spacing, useThemeColors, type AppColors } from '../../theme/tokens'
import { haptics } from '../../lib/haptics'

export interface BoardingPassSheetProps {
  visible: boolean
  visitId: string | null
  unitLabel: string
  condominiumName: string
  vehiclePlate?: string | null
  onClose: () => void
}

const formatPassDate = (iso: string) =>
  new Date(iso).toLocaleString('es-MX', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit'
  })

export function BoardingPassSheet({
  visible,
  visitId,
  unitLabel,
  condominiumName,
  vehiclePlate,
  onClose
}: BoardingPassSheetProps) {
  const colors = useThemeColors()
  const styles = React.useMemo(() => createStyles(colors), [colors])

  const [pass, setPass] = useState<VisitAccessPassDto | null>(null)
  const [loading, setLoading] = useState(false)
  const [sharing, setSharing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const passRef = useRef<View>(null)

  useEffect(() => {
    if (!visible || !visitId) {
      setPass(null)
      setError(null)
      return
    }

    let cancelled = false
    setLoading(true)
    setError(null)

    visitService
      .getAccessPass(visitId)
      .then((data) => {
        if (!cancelled) {
          setPass(data)
          haptics.success()
        }
      })
      .catch((err: any) => {
        if (!cancelled) {
          setError(err?.response?.data?.message || 'No se pudo cargar el pase QR.')
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [visible, visitId])

  const handleSharePass = async () => {
    if (!pass) return
    setSharing(true)
    haptics.medium()

    const shareMessage = `Pase QR de Acceso DomusCond\nVisitante: ${pass.visitorName}\nDestino: ${condominiumName} · ${unitLabel}\nCódigo: ${pass.accessCode}\nVálido: ${formatPassDate(pass.validFrom)} a ${formatPassDate(pass.validUntil)}`

    try {
      if (Platform.OS !== 'web' && passRef.current && (await Sharing.isAvailableAsync())) {
        const uri = await captureRef(passRef, {
          format: 'png',
          quality: 1
        })
        await Sharing.shareAsync(uri, {
          mimeType: 'image/png',
          dialogTitle: `Compartir pase QR de ${pass.visitorName}`
        })
      } else {
        await Share.share({
          title: 'Pase de acceso DomusCond',
          message: shareMessage
        })
      }
    } catch {
      // User dismissed share dialog
    } finally {
      setSharing(false)
    }
  }

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <ScrollView
          style={styles.fill} contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.topActions}>
            <Text style={styles.modalHeaderTitle}>Pase de Abordar · Visita QR</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Cerrar pase"
              onPress={onClose}
              style={styles.closeBtn}
            >
              <X size={22} color="#ffffff" />
            </Pressable>
          </View>

          {loading ? (
            <View style={styles.loadingCard}>
              <ActivityIndicator size="large" color={colors.brand[600]} />
              <Text style={styles.loadingText}>Generando pase QR seguro…</Text>
            </View>
          ) : error ? (
            <View style={styles.loadingCard}>
              <Text style={styles.errorText}>{error}</Text>
              <BigButton label="Cerrar" variant="secondary" onPress={onClose} />
            </View>
          ) : pass ? (
            <>
              <ViewShot ref={passRef} options={{ format: 'png', quality: 1 }}>
                <View style={styles.ticket}>
                  {/* Ticket Top Header */}
                  <View style={styles.ticketHeader}>
                    <View style={styles.brandRow}>
                      <View style={styles.brandBadge}>
                        <Building2 size={16} color="#ffffff" />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.condoName} numberOfLines={1}>
                          {condominiumName}
                        </Text>
                        <Text style={styles.passSubtitle}>PASE DE ACCESO EN CASETA</Text>
                      </View>
                      <StatusBadge
                        label={pass.isUsable ? 'Vigente' : pass.statusName}
                        tone={pass.isUsable ? 'success' : 'warning'}
                        size="sm"
                      />
                    </View>

                    <View style={styles.passengerRow}>
                      <View style={styles.passengerCol}>
                        <Text style={styles.fieldCaption}>VISITANTE</Text>
                        <View style={styles.inlineIconText}>
                          <User size={16} color="#bae6fd" />
                          <Text style={styles.visitorName} numberOfLines={1}>
                            {pass.visitorName}
                          </Text>
                        </View>
                      </View>
                      <View style={styles.unitCol}>
                        <Text style={styles.fieldCaption}>UNIDAD</Text>
                        <Text style={styles.unitValue}>{unitLabel}</Text>
                      </View>
                    </View>
                  </View>

                  {/* Perforated Divider */}
                  <View style={styles.perforationRow}>
                    <View style={styles.notchLeft} />
                    <View style={styles.dashedLine} />
                    <View style={styles.notchRight} />
                  </View>

                  {/* QR Code High Contrast Body */}
                  <View style={styles.qrSection}>
                    <View style={styles.qrFrame} testID="boarding-pass-qr">
                      <QRCode value={pass.accessCode} size={210} backgroundColor="#ffffff" color="#0f172a" />
                    </View>

                    <Text style={styles.codeCaption}>CÓDIGO DE ACCESO ÚNICO</Text>
                    <Text selectable testID="boarding-pass-code" style={styles.accessCode}>
                      {pass.accessCode}
                    </Text>

                    <View style={styles.detailsGrid}>
                      <View style={styles.detailItem}>
                        <Calendar size={14} color={colors.text.secondary} />
                        <Text style={styles.detailText}>
                          {formatPassDate(pass.validFrom)} – {formatPassDate(pass.validUntil)}
                        </Text>
                      </View>

                      {vehiclePlate ? (
                        <View style={styles.detailItem}>
                          <Car size={14} color={colors.text.secondary} />
                          <Text style={styles.detailText}>Placa: {vehiclePlate}</Text>
                        </View>
                      ) : null}
                    </View>

                    <View style={styles.securityNote}>
                      <ShieldCheck size={16} color={colors.brand[600]} />
                      <Text style={styles.securityNoteText}>
                        Muestra este código al guardia en caseta para registrar tu entrada o salida.
                      </Text>
                    </View>
                  </View>
                </View>
              </ViewShot>

              <View style={styles.bottomActions}>
                <BigButton
                  testID="share-boarding-pass-button"
                  label="Compartir pase por WhatsApp"
                  sublabel="Envía la tarjeta lista para escanear en caseta"
                  variant="success"
                  tactical
                  loading={sharing}
                  icon={<Share2 size={22} color="#ffffff" />}
                  onPress={handleSharePass}
                />
                <BigButton label="Listo" variant="secondary" onPress={onClose} />
              </View>
            </>
          ) : null}
        </ScrollView>
      </View>
    </Modal>
  )
}

function createStyles(colors: AppColors) {
  return StyleSheet.create({
    fill: { flex: 1, width: '100%' },
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.85)'
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: spacing.xl,
    gap: spacing.lg
  },
  topActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between'
  },
  modalHeaderTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#ffffff'
  },
  closeBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.15)',
    alignItems: 'center',
    justifyContent: 'center'
  },
  loadingCard: {
    backgroundColor: colors.surface.card,
    borderRadius: radius.xl,
    padding: spacing.xxxl,
    alignItems: 'center',
    gap: spacing.md
  },
  loadingText: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.text.secondary
  },
  errorText: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.danger.text,
    textAlign: 'center'
  },
  ticket: {
    backgroundColor: '#ffffff',
    borderRadius: 24,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 10 },
    elevation: 8
  },
  ticketHeader: {
    backgroundColor: colors.brand[700],
    padding: spacing.xl,
    gap: spacing.lg
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm
  },
  brandBadge: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center'
  },
  condoName: {
    fontSize: 15,
    fontWeight: '800',
    color: '#ffffff'
  },
  passSubtitle: {
    fontSize: 10,
    fontWeight: '700',
    color: '#bae6fd',
    letterSpacing: 1
  },
  passengerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    gap: spacing.md
  },
  passengerCol: {
    flex: 1,
    gap: 4
  },
  unitCol: {
    alignItems: 'flex-end',
    gap: 4
  },
  fieldCaption: {
    fontSize: 10,
    fontWeight: '800',
    color: '#bae6fd',
    letterSpacing: 1
  },
  inlineIconText: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6
  },
  visitorName: {
    fontSize: 20,
    fontWeight: '900',
    color: '#ffffff'
  },
  unitValue: {
    fontSize: 18,
    fontWeight: '900',
    color: '#ffffff',
    backgroundColor: 'rgba(255,255,255,0.16)',
    paddingHorizontal: 10,
    paddingVertical: 2,
    borderRadius: radius.sm
  },
  perforationRow: {
    height: 28,
    backgroundColor: '#ffffff',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between'
  },
  notchLeft: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#0f172a',
    marginLeft: -12
  },
  dashedLine: {
    flex: 1,
    height: 1,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderStyle: 'dashed',
    marginHorizontal: spacing.sm
  },
  notchRight: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#0f172a',
    marginRight: -12
  },
  qrSection: {
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.xl,
    alignItems: 'center',
    gap: spacing.sm
  },
  qrFrame: {
    padding: spacing.lg,
    backgroundColor: '#ffffff',
    borderRadius: radius.xl,
    borderWidth: 2,
    borderColor: colors.surface.border
  },
  codeCaption: {
    fontSize: 11,
    fontWeight: '800',
    color: colors.text.muted,
    letterSpacing: 1,
    marginTop: spacing.xs
  },
  accessCode: {
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    fontSize: 22,
    fontWeight: '900',
    color: colors.text.primary,
    letterSpacing: 1.5,
    backgroundColor: colors.surface.elevated,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.xs,
    borderRadius: radius.md
  },
  detailsGrid: {
    width: '100%',
    gap: 6,
    marginTop: spacing.xs,
    alignItems: 'center'
  },
  detailItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6
  },
  detailText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.text.secondary
  },
  securityNote: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.brand[50],
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.sm,
    marginTop: spacing.sm
  },
  securityNoteText: {
    flex: 1,
    fontSize: 12,
    color: colors.brand[900],
    lineHeight: 17,
    fontWeight: '500'
  },
  bottomActions: {
    gap: spacing.sm
  }
})
}
