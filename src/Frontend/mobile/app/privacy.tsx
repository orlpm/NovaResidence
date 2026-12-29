import React, { useCallback, useState } from 'react'
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { useFocusEffect, useRouter } from 'expo-router'
import { privacyService, toDisplayableApiError, type PrivacyNotice, type PrivacyStatus } from '@novaresidence/shared'
import { useAuthStore } from '../src/stores/authStore'
import { BigButton } from '../src/components/ui'
import { radius, spacing, useThemeColors, type AppColors } from '../src/theme/tokens'

export default function PrivacyScreen() {
  const colors = useThemeColors()
  const styles = React.useMemo(() => createStyles(colors), [colors])
  const router = useRouter()
  const { isAuthenticated } = useAuthStore()

  const [notice, setNotice] = useState<PrivacyNotice | null>(null)
  const [status, setStatus] = useState<PrivacyStatus | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [accepted, setAccepted] = useState(false)
  const [secondary, setSecondary] = useState(false)
  const [signerName, setSignerName] = useState('')
  const [signing, setSigning] = useState(false)

  const load = useCallback(async () => {
    setError(null)
    try {
      if (isAuthenticated) {
        const next = await privacyService.getStatus()
        setStatus(next)
        setNotice(next.notice)
      } else {
        setStatus(null)
        setNotice(await privacyService.getNotice())
      }
    } catch (requestError) {
      setError(toDisplayableApiError(requestError, 'No se pudo cargar el aviso de privacidad').message)
    }
  }, [isAuthenticated])

  useFocusEffect(useCallback(() => {
    void load()
  }, [load]))

  const sign = async () => {
    if (!notice) return
    setSigning(true)
    setError(null)
    try {
      const channel = Platform.OS === 'ios' ? 'ios' : Platform.OS === 'android' ? 'android' : 'web'
      const next = await privacyService.accept(notice, signerName.trim(), secondary, channel)
      setStatus(next)
      setNotice(next.notice)
    } catch (requestError) {
      setError(toDisplayableApiError(requestError, 'No se pudo guardar tu firma').message)
    } finally {
      setSigning(false)
    }
  }

  const canSign = accepted && signerName.trim().length >= 3 && !signing

  return (
    <ScrollView style={styles.fill} contentContainerStyle={styles.content}>
      <Text style={styles.kicker}>DomusCond</Text>
      <Text style={styles.title}>{notice?.title ?? 'Aviso de privacidad'}</Text>
      {notice ? (
        <Text style={styles.lead}>Versión {notice.version} · Vigente desde {notice.effectiveDate}</Text>
      ) : null}

      {error ? <Text testID="privacy-error" style={styles.error}>{error}</Text> : null}

      {notice?.sections.map((section) => (
        <View key={section.title} style={styles.section}>
          <Text style={styles.sectionTitle}>{section.title}</Text>
          {section.paragraphs.map((paragraph) => (
            <Text key={paragraph} style={styles.body}>{paragraph}</Text>
          ))}
          {section.items.map((item) => (
            <Text key={item} style={styles.body}>• {item}</Text>
          ))}
        </View>
      ))}

      {status?.acceptance ? (
        <Text testID="privacy-signed" style={styles.ok}>
          Firmaste la versión {status.acceptance.version} como {status.acceptance.signerName}.
        </Text>
      ) : null}

      {notice && isAuthenticated && status && !status.accepted ? (
        <View style={styles.card}>
          <Pressable testID="privacy-accept" onPress={() => setAccepted(!accepted)} style={styles.checkRow}>
            <View style={[styles.checkbox, accepted && styles.checkboxOn]} />
            <Text style={styles.body}>Leí y acepto el aviso de privacidad, versión {notice.version}.</Text>
          </Pressable>
          <Pressable testID="privacy-secondary" onPress={() => setSecondary(!secondary)} style={styles.checkRow}>
            <View style={[styles.checkbox, secondary && styles.checkboxOn]} />
            <Text style={styles.body}>{notice.secondaryPurposeLabel}</Text>
          </Pressable>
          <Text style={styles.label}>Firma con tu nombre completo</Text>
          <TextInput
            testID="privacy-signer"
            value={signerName}
            onChangeText={setSignerName}
            maxLength={160}
            placeholder="Nombre y apellidos"
            placeholderTextColor={colors.text.muted}
            style={styles.input}
          />
          <BigButton
            testID="privacy-sign"
            label="Firmar y continuar"
            variant="primary"
            loading={signing}
            disabled={!canSign}
            onPress={sign}
          />
        </View>
      ) : null}

      <BigButton label="Volver" variant="ghost" onPress={() => router.back()} />
    </ScrollView>
  )
}

function createStyles(colors: AppColors) {
  return StyleSheet.create({
    fill: { flex: 1, width: '100%', backgroundColor: colors.surface.background },
    content: { width: '100%', maxWidth: 640, alignSelf: 'center', padding: spacing.xl, paddingBottom: 120, gap: spacing.md },
    kicker: { fontSize: 13, fontWeight: '700', color: colors.brand[600] },
    title: { fontSize: 28, fontWeight: '800', color: colors.text.primary },
    lead: { fontSize: 14, lineHeight: 20, color: colors.text.secondary },
    section: { gap: spacing.xs },
    sectionTitle: { fontSize: 16, fontWeight: '800', color: colors.text.primary, marginTop: spacing.sm },
    body: { flex: 1, fontSize: 14, lineHeight: 21, color: colors.text.secondary },
    label: { fontSize: 13, fontWeight: '700', color: colors.text.primary },
    card: {
      backgroundColor: colors.surface.card,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: colors.surface.border,
      padding: spacing.lg,
      gap: spacing.md
    },
    checkRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
    checkbox: { width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: colors.brand[600], marginTop: 1 },
    checkboxOn: { backgroundColor: colors.brand[600] },
    input: {
      width: '100%',
      minHeight: 48,
      borderWidth: 1,
      borderColor: colors.surface.border,
      borderRadius: radius.md,
      backgroundColor: colors.surface.background,
      color: colors.text.primary,
      paddingHorizontal: spacing.md,
      fontSize: 16
    },
    ok: { fontSize: 14, lineHeight: 20, color: colors.success.solid },
    error: { fontSize: 14, lineHeight: 20, color: colors.danger.solid }
  })
}
