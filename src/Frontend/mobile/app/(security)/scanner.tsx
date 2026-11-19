import React, { useState } from 'react'
import {
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View
} from 'react-native'
import { CameraView, useCameraPermissions } from 'expo-camera'
import {
  ScanLine,
  CheckCircle2,
  XCircle,
  LogIn,
  LogOut,
  Car,
  User,
  Home,
  RotateCcw,
  Camera
} from 'lucide-react-native'
import {
  toDisplayableApiError,
  VisitAccessScanDto,
  visitService
} from '@novaresidence/shared'
import { BigButton, CondominiumHeaderBar } from '../../src/components/ui'
import { radius, spacing, useThemeColors, type AppColors } from '../../src/theme/tokens'
import { haptics } from '../../src/lib/haptics'

type ScanOutcome =
  | {
      kind: 'valid'
      code: string
      scan: VisitAccessScanDto
      confirmedAction?: 'in' | 'out'
    }
  | {
      kind: 'invalid'
      code: string
      reason: string
      visitorName?: string
      unitNumber?: string | null
    }

export default function SecurityScannerScreen() {
  const colors = useThemeColors()
  const styles = React.useMemo(() => createStyles(colors), [colors])

  const [permission, requestPermission] = useCameraPermissions()
  const [cameraActive, setCameraActive] = useState(false)
  const [manualCode, setManualCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [outcome, setOutcome] = useState<ScanOutcome | null>(null)

  const handleValidateCode = async (rawCode: string) => {
    const code = rawCode.trim().toUpperCase()
    if (!code || busy) return

    setBusy(true)
    setCameraActive(false)
    try {
      const scan = await visitService.scanAccessCode(code)

      if (scan.canCheckIn || scan.canCheckOut) {
        await haptics.success()
        setOutcome({
          kind: 'valid',
          code,
          scan
        })
      } else {
        await haptics.error()
        setOutcome({
          kind: 'invalid',
          code,
          reason: scan.message || 'El pase ya fue utilizado o no se encuentra vigente.',
          visitorName: scan.visitorName,
          unitNumber: scan.unitNumber
        })
      }
    } catch (err) {
      await haptics.error()
      const apiErr = toDisplayableApiError(
        err,
        'Código QR no válido o no pertenece a este condominio.'
      )
      setOutcome({
        kind: 'invalid',
        code,
        reason: apiErr.message
      })
    } finally {
      setBusy(false)
    }
  }

  const handleConfirmAccess = async (action: 'in' | 'out') => {
    if (!outcome || outcome.kind !== 'valid' || busy) return
    setBusy(true)
    try {
      const updated =
        action === 'in'
          ? await visitService.checkInWithAccessCode(outcome.code)
          : await visitService.checkOutWithAccessCode(outcome.code)

      await haptics.success()
      setOutcome({
        kind: 'valid',
        code: outcome.code,
        scan: updated,
        confirmedAction: action
      })
    } catch (err) {
      await haptics.error()
      const apiErr = toDisplayableApiError(err, 'No se pudo confirmar el movimiento.')
      setOutcome({
        kind: 'invalid',
        code: outcome.code,
        reason: apiErr.message,
        visitorName: outcome.scan.visitorName,
        unitNumber: outcome.scan.unitNumber
      })
    } finally {
      setBusy(false)
    }
  }

  const resetScanner = () => {
    setOutcome(null)
    setManualCode('')
  }

  // RESULTADO DE ESCANEO QR INEQUÍVOCO (PANTALLA COMPLETA VERDE / ROJA)
  if (outcome?.kind === 'valid') {
    const { scan, confirmedAction } = outcome
    return (
      <View testID="qr-scan-valid-screen" style={styles.validFullScreen}>
        <ScrollView style={styles.fill} contentContainerStyle={styles.fullScreenContent}>
          <View style={styles.outcomeBadgeCircle}>
            <CheckCircle2 size={64} color="#16a34a" />
          </View>

          <Text style={styles.outcomeHeaderTag}>
            {confirmedAction === 'in'
              ? 'ENTRADA CONFIRMADA'
              : confirmedAction === 'out'
                ? 'SALIDA CONFIRMADA'
                : 'PASE QR VÁLIDO'}
          </Text>

          <View style={styles.tacticalCard}>
            <View style={styles.infoBlock}>
              <Text style={styles.infoCaption}>VISITANTE AUTORIZADO</Text>
              <View style={styles.inlineRow}>
                <User size={24} color={colors.text.primary} />
                <Text style={styles.visitorGiantName}>{scan.visitorName}</Text>
              </View>
            </View>

            <View style={styles.divider} />

            <View style={styles.twoColRow}>
              <View style={styles.infoBlock}>
                <Text style={styles.infoCaption}>DESTINO / UNIDAD</Text>
                <View style={styles.inlineRow}>
                  <Home size={20} color={colors.brand[600]} />
                  <Text style={styles.unitGiantValue}>
                    {scan.unitNumber ? `Depto ${scan.unitNumber}` : 'Autorizado'}
                  </Text>
                </View>
              </View>

              <View style={styles.infoBlock}>
                <Text style={styles.infoCaption}>VEHÍCULO / PLACA</Text>
                <View style={styles.inlineRow}>
                  <Car size={20} color={colors.text.secondary} />
                  <Text style={styles.plateGiantValue}>
                    {scan.vehiclePlate || 'A PIE'}
                  </Text>
                </View>
              </View>
            </View>

            <Text style={styles.codeMonoLabel}>
              Código: {outcome.code} · {scan.visitorCount} persona(s)
            </Text>
          </View>

          <View style={styles.bottomTacticalZone}>
            {!confirmedAction && scan.canCheckIn ? (
              <BigButton
                testID="confirm-qr-checkin-button"
                label="CONFIRMAR ENTRADA"
                sublabel="Registrar ingreso y notificar al residente («Tu visita llegó»)"
                variant="primary"
                tactical
                loading={busy}
                icon={<LogIn size={26} color="#ffffff" />}
                onPress={() => handleConfirmAccess('in')}
                style={styles.confirmActionBtn}
              />
            ) : null}

            {!confirmedAction && scan.canCheckOut ? (
              <BigButton
                testID="confirm-qr-checkout-button"
                label="CONFIRMAR SALIDA"
                sublabel="El visitante ya estaba adentro · Registrar salida"
                variant="primary"
                tactical
                loading={busy}
                icon={<LogOut size={26} color="#ffffff" />}
                onPress={() => handleConfirmAccess('out')}
                style={styles.confirmActionBtn}
              />
            ) : null}

            <BigButton
              testID="scan-another-qr-button"
              label="Escanear otro pase"
              variant="secondary"
              tactical
              icon={<RotateCcw size={20} color={colors.text.primary} />}
              onPress={resetScanner}
            />
          </View>
        </ScrollView>
      </View>
    )
  }

  if (outcome?.kind === 'invalid') {
    return (
      <View testID="qr-scan-invalid-screen" style={styles.invalidFullScreen}>
        <ScrollView style={styles.fill} contentContainerStyle={styles.fullScreenContent}>
          <View style={styles.outcomeBadgeCircle}>
            <XCircle size={68} color="#dc2626" />
          </View>

          <Text style={styles.outcomeHeaderTag}>ACCESO DENEGADO</Text>

          <View style={styles.tacticalCard}>
            <Text style={styles.infoCaption}>MOTIVO EXACTO</Text>
            <Text testID="qr-invalid-reason-text" style={styles.denialReasonText}>
              {outcome.reason}
            </Text>

            {outcome.visitorName ? (
              <Text style={styles.denialSubText}>
                Visitante: {outcome.visitorName}
                {outcome.unitNumber ? ` · Depto ${outcome.unitNumber}` : ''}
              </Text>
            ) : null}

            <Text style={styles.codeMonoLabel}>Código leído: {outcome.code}</Text>
          </View>

          <View style={styles.bottomTacticalZone}>
            <BigButton
              testID="retry-scan-qr-button"
              label="Intentar con otro código"
              variant="secondary"
              tactical
              icon={<RotateCcw size={22} color={colors.text.primary} />}
              onPress={resetScanner}
            />
          </View>
        </ScrollView>
      </View>
    )
  }

  return (
    <View style={styles.root}>
      <CondominiumHeaderBar
        title="Escáner de Pase QR"
        subtitle="Apunta al código del visitante o teclea NRV-XXXX"
        dark
      />

      <ScrollView
        style={styles.fill} contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* CÁMARA EN VIVO */}
        {cameraActive && Platform.OS !== 'web' ? (
          <View style={styles.cameraContainer}>
            <CameraView
              style={styles.cameraView}
              facing="back"
              barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
              onBarcodeScanned={(event) => {
                if (event.data) {
                  handleValidateCode(event.data)
                }
              }}
            />
            <View style={styles.cameraOverlay}>
              <Text style={styles.cameraHint}>Centra el código QR dentro del recuadro</Text>
              <BigButton
                label="Detener cámara"
                variant="secondary"
                onPress={() => setCameraActive(false)}
              />
            </View>
          </View>
        ) : (
          <View style={styles.scannerHeroBox}>
            <View style={styles.scannerIconCircle}>
              <ScanLine size={44} color={colors.success.solid} />
            </View>
            <Text style={styles.scannerHeroTitle}>Lector Táctico de Caseta</Text>
            <Text style={styles.scannerHeroSub}>
              Lee el pase QR del teléfono del visitante o ingresa los 12 caracteres del código NRV.
            </Text>

            <BigButton
              testID="activate-camera-button"
              label="ABRIR CÁMARA ESCÁNER QR"
              variant="success"
              tactical
              icon={<Camera size={24} color="#ffffff" />}
              onPress={async () => {
                if (Platform.OS === 'web') return
                if (!permission?.granted) {
                  const res = await requestPermission()
                  if (!res.granted) return
                }
                setCameraActive(true)
              }}
              style={{ width: '100%' }}
            />
          </View>
        )}

        {/* ENTRADA MANUAL DEL CÓDIGO NRV */}
        <View style={styles.manualCard}>
          <Text style={styles.manualTitle}>Validación por Código NRV</Text>
          <Text style={styles.manualSubtitle}>
            Si la pantalla del visitante tiene brillo bajo o llega por mensaje:
          </Text>

          <TextInput
            testID="scanner-manual-code-input"
            value={manualCode}
            onChangeText={(txt) => setManualCode(txt.toUpperCase())}
            autoCapitalize="characters"
            placeholder="NRV-XXXX-XXXX-XXXX"
            placeholderTextColor={colors.text.muted}
            style={styles.codeInput}
          />

          <BigButton
            testID="scanner-validate-code-button"
            label="VALIDAR PASE AHORA"
            variant="primary"
            tactical
            loading={busy}
            disabled={!manualCode.trim()}
            onPress={() => handleValidateCode(manualCode)}
          />
        </View>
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
  content: {
    padding: spacing.xl,
    paddingBottom: 120,
    gap: spacing.lg
  },
  scannerHeroBox: {
    backgroundColor: colors.surface.card,
    borderRadius: radius.xl,
    padding: spacing.xl,
    borderWidth: 1.5,
    borderColor: colors.surface.border,
    alignItems: 'center',
    gap: spacing.md
  },
  scannerIconCircle: {
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: colors.success.bg,
    alignItems: 'center',
    justifyContent: 'center'
  },
  scannerHeroTitle: {
    fontSize: 20,
    fontWeight: '900',
    color: colors.text.primary
  },
  scannerHeroSub: {
    fontSize: 14,
    color: colors.text.secondary,
    textAlign: 'center',
    lineHeight: 20
  },
  cameraContainer: {
    borderRadius: radius.xl,
    overflow: 'hidden',
    backgroundColor: '#000000',
    height: 360
  },
  cameraView: {
    flex: 1
  },
  cameraOverlay: {
    padding: spacing.md,
    backgroundColor: 'rgba(15, 23, 42, 0.85)',
    gap: spacing.sm
  },
  cameraHint: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
    textAlign: 'center'
  },
  manualCard: {
    backgroundColor: colors.surface.card,
    borderRadius: radius.xl,
    padding: spacing.xl,
    borderWidth: 1.5,
    borderColor: colors.surface.border,
    gap: spacing.md
  },
  manualTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: colors.text.primary
  },
  manualSubtitle: {
    fontSize: 13,
    color: colors.text.secondary,
    marginTop: -6
  },
  codeInput: {
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    backgroundColor: colors.surface.background,
    borderWidth: 2,
    borderColor: colors.surface.border,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.lg,
    minHeight: 62,
    fontSize: 20,
    fontWeight: '900',
    color: colors.text.primary,
    textAlign: 'center',
    letterSpacing: 1.5
  },
  // FULL SCREEN FEEDBACK STATES
  validFullScreen: {
    flex: 1,
    backgroundColor: '#16a34a'
  },
  invalidFullScreen: {
    flex: 1,
    backgroundColor: '#dc2626'
  },
  fullScreenContent: {
    flexGrow: 1,
    padding: spacing.xl,
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.xl
  },
  outcomeBadgeCircle: {
    width: 108,
    height: 108,
    borderRadius: 54,
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: spacing.lg,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6
  },
  outcomeHeaderTag: {
    fontSize: 28,
    fontWeight: '900',
    color: '#ffffff',
    letterSpacing: 1,
    textAlign: 'center'
  },
  tacticalCard: {
    width: '100%',
    backgroundColor: '#ffffff',
    borderRadius: radius.xl,
    padding: spacing.xl,
    gap: spacing.md,
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 5
  },
  infoBlock: {
    gap: 6
  },
  infoCaption: {
    fontSize: 11,
    fontWeight: '800',
    color: colors.text.muted,
    letterSpacing: 1
  },
  inlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm
  },
  visitorGiantName: {
    fontSize: 24,
    fontWeight: '900',
    color: colors.text.primary,
    flex: 1
  },
  divider: {
    height: 1,
    backgroundColor: colors.surface.border
  },
  twoColRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.md
  },
  unitGiantValue: {
    fontSize: 20,
    fontWeight: '900',
    color: colors.brand[700]
  },
  plateGiantValue: {
    fontSize: 19,
    fontWeight: '900',
    color: colors.text.primary
  },
  codeMonoLabel: {
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    fontSize: 13,
    fontWeight: '700',
    color: colors.text.secondary,
    marginTop: spacing.xs
  },
  denialReasonText: {
    fontSize: 24,
    fontWeight: '900',
    color: '#b91c1c',
    lineHeight: 30
  },
  denialSubText: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.text.primary
  },
  bottomTacticalZone: {
    width: '100%',
    gap: spacing.md,
    marginBottom: spacing.md
  },
  confirmActionBtn: {
    backgroundColor: '#0f172a',
    minHeight: 74
  }
})
}
