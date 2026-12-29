import React, { useEffect, useState } from 'react'
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { privacyService, toDisplayableApiError, type PrivacyStatus } from '@novaresidence/shared'
import { useAuthStore } from '../../stores/authStore'
import { BigButton } from '../ui'
import { radius, spacing, useThemeColors, type AppColors } from '../../theme/tokens'

export function PrivacyGate() {
  const colors = useThemeColors()
  const styles = React.useMemo(() => createStyles(colors), [colors])
  const { isAuthenticated, user, logout } = useAuthStore()
  const userId = isAuthenticated ? user?.id : undefined

  const [status, setStatus] = useState<PrivacyStatus | null>(null)
  const [accepted, setAccepted] = useState(false)
  const [secondary, setSecondary] = useState(false)
  const [signerName, setSignerName] = useState('')
  const [signing, setSigning] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    setStatus(null)
    setAccepted(false)
    setSecondary(false)
    setSignerName('')
    setError(null)
    if (!userId) return
    let active = true
    privacyService.getStatus()
      .then((next) => { if (active) setStatus(next) })
      .catch(() => { if (active) setStatus(null) })
    return () => { active = false }
  }, [userId])

  if (!userId || !status || status.accepted) return null

  const notice = status.notice
  const canSign = accepted && signerName.trim().length >= 3 && !signing

  const sign = async () => {
    setSigning(true)
    setError(null)
    try {
      const channel = Platform.OS === 'ios' ? 'ios' : Platform.OS === 'android' ? 'android' : 'web'
      setStatus(await privacyService.accept(notice, signerName.trim(), secondary, channel))
    } catch (requestError) {
      setError(toDisplayableApiError(requestError, 'No se pudo guardar tu firma').message)
    } finally {
      setSigning(false)
    }
  }

  return (
    <Modal visible animationType="slide" onRequestClose={() => undefined}>
      <ScrollView style={styles.fill} contentContainerStyle={styles.content}>
        <Text style={styles.title}>{notice.title}</Text>
        <Text style={styles.lead}>Versión {notice.version}. Léelo y fírmalo para continuar.</Text>
        <Text style={styles.body}>{notice.summary}</Text>
        {notice.sections.map((section) => (
          <View key={section.title} style={styles.section}>
            <Text style={styles.sectionTitle}>{section.title}</Text>
            {section.paragraphs.map((paragraph) => <Text key={paragraph} style={styles.body}>{paragraph}</Text>)}
            {section.items.map((item) => <Text key={item} style={styles.body}>• {item}</Text>)}
          </View>
        ))}
        <Pressable testID="privacy-accept" onPress={() => setAccepted(!accepted)} style={styles.checkRow}>
          <View style={[styles.checkbox, accepted && styles.checkboxOn]} />
          <Text style={styles.body}>Leí y acepto el aviso de privacidad, versión {notice.version}.</Text>
        </Pressable>
        <Pressable testID="privacy-secondary" onPress={() => setSecondary(!secondary)} style={styles.checkRow}>
          <View style={[styles.checkbox, secondary && styles.checkboxOn]} />
          <Text style={styles.body}>{notice.secondaryPurposeLabel}</Text>
        </Pressable>
        <TextInput
          testID="privacy-signer"
          value={signerName}
          onChangeText={setSignerName}
          maxLength={160}
          placeholder="Firma con tu nombre completo"
          placeholderTextColor={colors.text.muted}
          style={styles.input}
        />
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <BigButton testID="privacy-sign" label="Firmar y continuar" variant="primary" loading={signing} disabled={!canSign} onPress={sign} />
        <BigButton label="Cerrar sesión" variant="ghost" disabled={signing} onPress={() => { void logout() }} />
      </ScrollView>
    </Modal>
  )
}

function createStyles(colors: AppColors) {
  return StyleSheet.create({
    fill: { flex: 1, backgroundColor: colors.surface.background },
    content: { padding: spacing.xl, paddingTop: 56, paddingBottom: 48, gap: spacing.md },
    title: { fontSize: 26, fontWeight: '800', color: colors.text.primary },
    lead: { fontSize: 14, color: colors.text.secondary },
    section: { gap: spacing.xs },
    sectionTitle: { fontSize: 16, fontWeight: '800', color: colors.text.primary },
    body: { flex: 1, fontSize: 14, lineHeight: 21, color: colors.text.secondary },
    checkRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
    checkbox: { width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: colors.brand[600], marginTop: 1 },
    checkboxOn: { backgroundColor: colors.brand[600] },
    input: {
      minHeight: 48,
      borderWidth: 1,
      borderColor: colors.surface.border,
      borderRadius: radius.md,
      color: colors.text.primary,
      paddingHorizontal: spacing.md,
      fontSize: 16
    },
    error: { fontSize: 14, color: colors.danger.solid }
  })
}
