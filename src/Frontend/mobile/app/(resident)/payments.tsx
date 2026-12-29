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
import * as ImagePicker from 'expo-image-picker'
import {
  CreditCard,
  Camera,
  Image as ImageIcon,
  Receipt,
  Clock
} from 'lucide-react-native'
import {
  billingService,
  ChargeListDto,
  ChargePaymentDto,
  ChargeStatus,
  PaymentMethod,
  paymentMethodNames,
  residentService,
  toDisplayableApiError,
  UploadableFile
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
import { chargesVisibleToResident, payableCharges } from '../../src/lib/residentCharges'

export default function ResidentPaymentsScreen() {
  const colors = useThemeColors()
  const styles = React.useMemo(() => createStyles(colors), [colors])

  const { user, residentInfo, apiBaseUrl } = useAuthStore()

  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [charges, setCharges] = useState<ChargeListDto[]>([])
  const [filterStatus, setFilterStatus] = useState<'all' | 'pending' | 'paid'>('all')
  const [unitNumber, setUnitNumber] = useState(residentInfo?.unitNumber || '')

  // Payment sheet state
  const [selectedCharge, setSelectedCharge] = useState<ChargeListDto | null>(null)
  const [payAll, setPayAll] = useState(false)
  const [paymentAmount, setPaymentAmount] = useState('')
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(PaymentMethod.BankTransfer)
  const [referenceNumber, setReferenceNumber] = useState('')
  const [notes, setNotes] = useState('')
  const [proofAsset, setProofAsset] = useState<UploadableFile | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  // Receipt sheet state
  const [selectedReceipt, setSelectedReceipt] = useState<{
    payment: ChargePaymentDto
    concept: string
  } | null>(null)

  const loadCharges = useCallback(async () => {
    if (!user?.id) {
      setLoading(false)
      return
    }
    try {
      const resident = residentInfo || (await residentService.getResidentInfo(user.id))
      if (resident?.unitId) {
        setUnitNumber(resident.unitNumber || '')
        const list = await billingService.getUnitCharges(resident.unitId)
        setCharges(chargesVisibleToResident(list || [], resident))
      }
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [user?.id, residentInfo])

  useEffect(() => {
    loadCharges()
  }, [loadCharges])

  const resetPaymentForm = (amount: string) => {
    setPaymentAmount(amount)
    setPaymentMethod(PaymentMethod.BankTransfer)
    setReferenceNumber('')
    setNotes('')
    setProofAsset(null)
    setErrorMessage(null)
  }

  const openPaymentSheet = (charge: ChargeListDto) => {
    setPayAll(false)
    setSelectedCharge(charge)
    resetPaymentForm(charge.balance.toFixed(2))
  }

  const openPayAllSheet = () => {
    const total = payableCharges(charges).reduce((sum, charge) => sum + charge.balance, 0)
    setSelectedCharge(null)
    setPayAll(true)
    resetPaymentForm(total.toFixed(2))
  }

  const pickProofImage = async (fromCamera: boolean) => {
    try {
      const result = fromCamera
        ? await ImagePicker.launchCameraAsync({
            mediaTypes: ['images'],
            quality: 0.82
          })
        : await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ['images'],
            quality: 0.82
          })

      if (!result.canceled && result.assets[0]) {
        const asset = result.assets[0]
        if (asset.fileSize && asset.fileSize > 8 * 1024 * 1024) {
          setErrorMessage('El archivo no debe superar 8 MB.')
          return
        }
        setProofAsset({
          uri: asset.uri,
          name: asset.fileName || `comprobante-${Date.now()}.jpg`,
          type: asset.mimeType || 'image/jpeg',
          size: asset.fileSize
        })
        setErrorMessage(null)
      }
    } catch {
      setErrorMessage('No se pudo abrir la cámara o galería.')
    }
  }

  const handleConfirmPayment = async () => {
    const targets = payAll ? payableCharges(charges) : selectedCharge ? [selectedCharge] : []
    if (targets.length === 0) return

    const amount = parseFloat(paymentAmount)
    if (!payAll && (isNaN(amount) || amount <= 0)) {
      setErrorMessage('Ingresa un monto válido.')
      return
    }
    if (!payAll && selectedCharge && amount > selectedCharge.balance + 0.01) {
      setErrorMessage('El monto no puede superar el saldo pendiente.')
      return
    }
    if (paymentMethod === PaymentMethod.BankTransfer && !proofAsset) {
      setErrorMessage('Adjunta la foto del comprobante para transferencia bancaria.')
      return
    }

    setErrorMessage(null)
    setSubmitting(true)
    try {
      let proofImageUrl: string | undefined
      if (proofAsset) {
        if (Platform.OS === 'web' && proofAsset.uri) {
          const blob = await fetch(proofAsset.uri).then((r) => r.blob())
          proofImageUrl = await billingService.uploadPaymentProof(blob)
        } else {
          proofImageUrl = await billingService.uploadPaymentProof(proofAsset)
        }
      }

      if (payAll) {
        await billingService.recordPaymentsBatch({
          payments: targets.map((charge) => ({ chargeId: charge.id, amount: charge.balance })),
          paymentMethod,
          paymentDate: new Date().toISOString(),
          referenceNumber: referenceNumber.trim() || null,
          notes: notes.trim() || 'Pago del saldo completo',
          proofImageUrl: proofImageUrl || null
        })
      } else {
        await billingService.recordPayment({
          chargeId: targets[0].id,
          amount,
          paymentMethod,
          paymentDate: new Date().toISOString(),
          referenceNumber: referenceNumber.trim() || null,
          notes: notes.trim() || null,
          proofImageUrl: proofImageUrl || null
        })
      }

      haptics.success()
      setSelectedCharge(null)
      setPayAll(false)
      await loadCharges()
    } catch (err) {
      const apiErr = toDisplayableApiError(err, 'No se pudo registrar el pago.')
      setErrorMessage(apiErr.message)
      await loadCharges()
    } finally {
      setSubmitting(false)
    }
  }

  const totalBalance = charges.reduce((sum, c) => sum + (c.balance || 0), 0)
  const totalOverdue = charges
    .filter((c) => c.status === ChargeStatus.Overdue || c.isOverdue)
    .reduce((sum, c) => sum + (c.balance || 0), 0)

  const filteredCharges = charges.filter((c) => {
    if (filterStatus === 'pending') return c.balance > 0
    if (filterStatus === 'paid') return c.status === ChargeStatus.Paid || c.balance <= 0
    return true
  })
  const pendingCharges = payableCharges(charges)
  const emptyCopy =
    filterStatus === 'paid'
      ? {
          title: 'Aún no hay pagos con recibo',
          description: 'Cuando registres un pago, el folio REC aparecerá en esta lista.'
        }
      : filterStatus === 'pending'
        ? {
            title: 'No tienes pagos pendientes',
            description: 'Los cargos por cubrir se muestran en esta lista.'
          }
        : {
            title: 'No hay cargos en tu estado de cuenta',
            description: 'Cuando administración registre un cargo, lo verás aquí.'
          }

  return (
    <View style={styles.root}>
      <CondominiumHeaderBar
        title="Estado de Cuenta"
        subtitle={unitNumber ? `Depto ${unitNumber} · Cuotas y Recibos REC` : 'Cuotas y Recibos REC'}
      />

      <ScrollView
        style={styles.fill} contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true)
              loadCharges()
            }}
          />
        }
        showsVerticalScrollIndicator={false}
      >
        {/* SUMMARY BANNER */}
        <View style={styles.summaryRow}>
          <View style={styles.summaryCard}>
            <Text style={styles.summaryLabel}>SALDO TOTAL</Text>
            <Text
              style={[
                styles.summaryAmount,
                { color: totalBalance > 0 ? colors.danger.solid : colors.success.solid }
              ]}
            >
              ${totalBalance.toFixed(2)}
            </Text>
          </View>
          <View style={styles.summaryCard}>
            <Text style={styles.summaryLabel}>VENCIDO</Text>
            <Text
              style={[
                styles.summaryAmount,
                { color: totalOverdue > 0 ? colors.danger.solid : colors.text.secondary }
              ]}
            >
              ${totalOverdue.toFixed(2)}
            </Text>
          </View>
        </View>

        {pendingCharges.length > 0 ? (
          <BigButton
            testID="pay-all-charges-button"
            label={`Pagar todo · $${pendingCharges.reduce((sum, charge) => sum + charge.balance, 0).toFixed(2)}`}
            onPress={openPayAllSheet}
            icon={<CreditCard size={18} color="#ffffff" />}
          />
        ) : null}

        {/* FILTER CHIPS */}
        <View style={styles.chipsRow}>
          {[
            { id: 'all' as const, label: 'Todos' },
            { id: 'pending' as const, label: 'Pendientes' },
            { id: 'paid' as const, label: 'Pagados / Con Recibo' }
          ].map((tab) => {
            const active = filterStatus === tab.id
            return (
              <Pressable
                key={tab.id}
                onPress={() => setFilterStatus(tab.id)}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>
                  {tab.label}
                </Text>
              </Pressable>
            )
          })}
        </View>

        {loading ? (
          <CardSkeletonList count={3} />
        ) : filteredCharges.length === 0 ? (
          <EmptyState
            icon={<Receipt size={34} color={colors.text.secondary} />}
            title={emptyCopy.title}
            description={emptyCopy.description}
          />
        ) : (
          filteredCharges.map((charge) => {
            const isPaid = charge.status === ChargeStatus.Paid || charge.balance <= 0
            const badgeTone = charge.hasUnverifiedPayments
              ? 'warning'
              : isPaid
                ? 'success'
                : charge.isOverdue || charge.status === ChargeStatus.Overdue
                  ? 'danger'
                  : 'warning'

            const badgeLabel = charge.hasUnverifiedPayments
              ? 'Por verificar'
              : charge.statusName

            const canPay =
              charge.balance > 0 &&
              charge.status !== ChargeStatus.Cancelled &&
              charge.status !== ChargeStatus.Forgiven

            return (
              <ActionCard
                key={charge.id}
                testID={`charge-card-${charge.id}`}
                title={charge.concept}
                subtitle={`${charge.feeTypeName} · Vence ${new Date(
                  charge.dueDate
                ).toLocaleDateString('es-MX')}`}
                meta={`Monto: $${charge.amount.toFixed(2)} · Pagado: $${charge.paidAmount.toFixed(2)}`}
                amountOrDate={`Saldo $${charge.balance.toFixed(2)}`}
                badgeLabel={badgeLabel}
                badgeTone={badgeTone}
                icon={<CreditCard size={22} color={colors.brand[600]} />}
                actionLabel={canPay ? 'Subir comprobante / Pagar' : undefined}
                onActionPress={canPay ? () => openPaymentSheet(charge) : undefined}
              >
                {charge.payments && charge.payments.length > 0 ? (
                  <View style={styles.paymentsList}>
                    <Text style={styles.paymentsHeader}>Pagos y Recibos REC</Text>
                    {charge.payments.map((p) => (
                      <View key={p.id} style={styles.paymentItem}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.paymentTitle}>
                            ${p.amount.toFixed(2)} · {p.paymentMethodName}
                          </Text>
                          <Text style={styles.paymentSub}>
                            {p.receiptNumber ? `Folio ${p.receiptNumber} · ` : ''}
                            {p.isVerified ? 'Verificado' : 'En revisión'}
                          </Text>
                        </View>
                        {p.receiptNumber ? (
                          <Pressable
                            testID={`view-receipt-${p.id}`}
                            onPress={() =>
                              setSelectedReceipt({ payment: p, concept: charge.concept })
                            }
                            style={styles.receiptBtn}
                          >
                            <Receipt size={14} color={colors.brand[700]} />
                            <Text style={styles.receiptBtnText}>Ver recibo</Text>
                          </Pressable>
                        ) : null}
                      </View>
                    ))}
                  </View>
                ) : null}
              </ActionCard>
            )
          })
        )}
      </ScrollView>

      {/* REGISTRAR PAGO Y SUBIR COMPROBANTE SHEET */}
      <BottomSheet
        visible={payAll || !!selectedCharge}
        title={payAll ? 'Pagar todo' : 'Registrar Pago'}
        subtitle={
          payAll
            ? `${pendingCharges.length} cargo(s) · primero los vencidos`
            : selectedCharge
              ? `${selectedCharge.concept} · Saldo $${selectedCharge.balance.toFixed(2)}`
              : ''
        }
        onClose={() => {
          setSelectedCharge(null)
          setPayAll(false)
        }}
      >
        {errorMessage ? (
          <View style={styles.errorBanner}>
            <Text style={styles.errorText}>{errorMessage}</Text>
          </View>
        ) : null}

        <View style={styles.fieldGroup}>
          <View style={styles.labelRow}>
            <Text style={styles.label}>Monto a pagar ($ MXN)</Text>
            {selectedCharge && !payAll ? (
              <Pressable
                onPress={() => setPaymentAmount(selectedCharge.balance.toFixed(2))}
              >
                <Text style={styles.quickFillText}>Pagar saldo de este cargo</Text>
              </Pressable>
            ) : null}
          </View>
          {payAll ? (
            <Text style={styles.input}>
              ${pendingCharges.reduce((sum, charge) => sum + charge.balance, 0).toFixed(2)} · un comprobante para cada cargo pendiente
            </Text>
          ) : (
            <TextInput
              testID="payment-amount-input"
              value={paymentAmount}
              onChangeText={setPaymentAmount}
              keyboardType="decimal-pad"
              placeholder="0.00"
              placeholderTextColor={colors.text.muted}
              style={styles.input}
            />
          )}
        </View>

        <View style={styles.fieldGroup}>
          <Text style={styles.label}>Método de pago</Text>
          <View style={styles.chipsRow}>
            {[
              PaymentMethod.BankTransfer,
              PaymentMethod.SPEI,
              PaymentMethod.Cash,
              PaymentMethod.DebitCard
            ].map((m) => {
              const active = paymentMethod === m
              return (
                <Pressable
                  key={m}
                  onPress={() => setPaymentMethod(m)}
                  style={[styles.chip, active && styles.chipActive]}
                >
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>
                    {paymentMethodNames[m]}
                  </Text>
                </Pressable>
              )
            })}
          </View>
        </View>

        {paymentMethod === PaymentMethod.BankTransfer ? (
          <View style={styles.fieldGroup}>
            <Text style={styles.label}>Comprobante de transferencia *</Text>
            <View style={styles.uploadButtonsRow}>
              <Pressable
                onPress={() => pickProofImage(true)}
                style={styles.uploadPickerBtn}
              >
                <Camera size={20} color={colors.brand[600]} />
                <Text style={styles.uploadPickerText}>Tomar Foto</Text>
              </Pressable>
              <Pressable
                onPress={() => pickProofImage(false)}
                style={styles.uploadPickerBtn}
              >
                <ImageIcon size={20} color={colors.brand[600]} />
                <Text style={styles.uploadPickerText}>Elegir de Galería</Text>
              </Pressable>
            </View>

            {proofAsset?.uri ? (
              <View style={styles.previewWrap}>
                <Image source={{ uri: proofAsset.uri }} style={styles.previewImage} />
                <Text style={styles.previewName} numberOfLines={1}>
                  {proofAsset.name}
                </Text>
              </View>
            ) : null}
          </View>
        ) : null}

        <View style={styles.fieldGroup}>
          <Text style={styles.label}>Folio o referencia bancaria (opcional)</Text>
          <TextInput
            value={referenceNumber}
            onChangeText={setReferenceNumber}
            placeholder="Ej. Clave de rastreo o referencia"
            placeholderTextColor={colors.text.muted}
            style={styles.input}
          />
        </View>

        <View style={styles.fieldGroup}>
          <Text style={styles.label}>Nota corta (opcional)</Text>
          <TextInput
            value={notes}
            onChangeText={setNotes}
            placeholder="Comentario para administración"
            placeholderTextColor={colors.text.muted}
            style={styles.input}
          />
        </View>

        <BigButton
          testID="confirm-payment-submit-button"
          label="Confirmar y Enviar Pago"
          loading={submitting}
          onPress={handleConfirmPayment}
        />
      </BottomSheet>

      {/* RECIBO FOLIADO REC-… SHEET */}
      <BottomSheet
        visible={!!selectedReceipt}
        title="Recibo de Pago"
        subtitle={selectedReceipt?.payment.receiptNumber || 'Folio REC'}
        onClose={() => setSelectedReceipt(null)}
      >
        {selectedReceipt ? (
          <View style={styles.receiptSheetBody}>
            <View style={styles.receiptFolioBox}>
              <Text style={styles.receiptFolioCaption}>FOLIO OFICIAL</Text>
              <Text selectable style={styles.receiptFolioCode}>
                {selectedReceipt.payment.receiptNumber}
              </Text>
            </View>

            <View style={styles.receiptRow}>
              <Text style={styles.receiptRowLabel}>Concepto</Text>
              <Text style={styles.receiptRowVal}>{selectedReceipt.concept}</Text>
            </View>

            <View style={styles.receiptRow}>
              <Text style={styles.receiptRowLabel}>Monto pagado</Text>
              <Text style={styles.receiptRowAmount}>
                ${selectedReceipt.payment.amount.toFixed(2)} MXN
              </Text>
            </View>

            <View style={styles.receiptRow}>
              <Text style={styles.receiptRowLabel}>Método</Text>
              <Text style={styles.receiptRowVal}>
                {selectedReceipt.payment.paymentMethodName}
              </Text>
            </View>

            <View style={styles.receiptRow}>
              <Text style={styles.receiptRowLabel}>Fecha</Text>
              <Text style={styles.receiptRowVal}>
                {new Date(selectedReceipt.payment.paymentDate).toLocaleString('es-MX')}
              </Text>
            </View>

            <View style={styles.receiptRow}>
              <Text style={styles.receiptRowLabel}>Estado</Text>
              <StatusBadge
                label={selectedReceipt.payment.isVerified ? 'Verificado' : 'Por verificar'}
                tone={selectedReceipt.payment.isVerified ? 'success' : 'warning'}
                size="sm"
              />
            </View>

            {selectedReceipt.payment.proofImageUrl ? (
              <View style={styles.proofPreviewContainer}>
                <Text style={styles.receiptRowLabel}>Comprobante adjunto</Text>
                <Image
                  source={{
                    uri:
                      resolveMediaUrl(selectedReceipt.payment.proofImageUrl, apiBaseUrl) ||
                      undefined
                  }}
                  style={styles.receiptProofImage}
                  resizeMode="contain"
                />
              </View>
            ) : null}

            <BigButton label="Cerrar recibo" onPress={() => setSelectedReceipt(null)} />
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
  content: { padding: spacing.xl, paddingBottom: 120, gap: spacing.md },
  summaryRow: { flexDirection: 'row', gap: spacing.md },
  summaryCard: {
    flex: 1,
    backgroundColor: colors.surface.card,
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.surface.border,
    gap: 4
  },
  summaryLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: colors.text.muted,
    letterSpacing: 0.8
  },
  summaryAmount: {
    fontSize: 22,
    fontWeight: '900'
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm
  },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: 9,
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
  paymentsList: {
    borderTopWidth: 1,
    borderTopColor: colors.surface.elevated,
    paddingTop: spacing.sm,
    gap: spacing.xs
  },
  paymentsHeader: {
    fontSize: 12,
    fontWeight: '800',
    color: colors.text.secondary,
    marginBottom: 2
  },
  paymentItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surface.background,
    borderRadius: radius.md,
    padding: spacing.sm,
    gap: spacing.sm
  },
  paymentTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.text.primary
  },
  paymentSub: {
    fontSize: 11,
    color: colors.text.secondary
  },
  receiptBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.brand[50],
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
    borderRadius: radius.md
  },
  receiptBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.brand[700]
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
  labelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center'
  },
  label: {
    fontSize: 14,
    fontWeight: '800',
    color: colors.text.primary
  },
  quickFillText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.brand[600]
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
  uploadButtonsRow: {
    flexDirection: 'row',
    gap: spacing.sm
  },
  uploadPickerBtn: {
    flex: 1,
    minHeight: 54,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderColor: colors.brand[200],
    backgroundColor: colors.brand[50],
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs
  },
  uploadPickerText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.brand[700]
  },
  previewWrap: {
    alignItems: 'center',
    gap: 4,
    marginTop: spacing.xs
  },
  previewImage: {
    width: '100%',
    height: 150,
    borderRadius: radius.md
  },
  previewName: {
    fontSize: 12,
    color: colors.text.secondary
  },
  receiptSheetBody: {
    gap: spacing.md
  },
  receiptFolioBox: {
    backgroundColor: colors.brand[50],
    borderRadius: radius.lg,
    padding: spacing.lg,
    alignItems: 'center',
    gap: 4
  },
  receiptFolioCaption: {
    fontSize: 10,
    fontWeight: '800',
    color: colors.brand[700],
    letterSpacing: 1
  },
  receiptFolioCode: {
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    fontSize: 18,
    fontWeight: '900',
    color: colors.text.primary
  },
  receiptRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: colors.surface.elevated
  },
  receiptRowLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.text.secondary
  },
  receiptRowVal: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.text.primary
  },
  receiptRowAmount: {
    fontSize: 17,
    fontWeight: '900',
    color: colors.success.solid
  },
  proofPreviewContainer: {
    gap: spacing.xs,
    marginTop: spacing.xs
  },
  receiptProofImage: {
    width: '100%',
    height: 180,
    borderRadius: radius.md,
    backgroundColor: colors.surface.elevated
  }
})
}
