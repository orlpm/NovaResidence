import React, { useState } from 'react'
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View
} from 'react-native'
import { useRouter } from 'expo-router'
import { ArrowLeft, MailCheck, Mail } from 'lucide-react-native'
import { authService, toDisplayableApiError } from '@novaresidence/shared'
import { BigButton } from '../../src/components/ui'
import { radius, spacing, useThemeColors, type AppColors } from '../../src/theme/tokens'

export default function ForgotPasswordScreen() {
  const colors = useThemeColors()
  const styles = React.useMemo(() => createStyles(colors), [colors])

  const router = useRouter()
  const [email, setEmail] = useState('')
  const [loading, setLoading] = useState(false)
  const [sent, setSent] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const handleSubmit = async () => {
    if (!email.trim()) {
      setErrorMessage('Por favor escribe tu correo electrónico.')
      return
    }
    setErrorMessage(null)
    setLoading(true)
    try {
      await authService.forgotPassword(email.trim())
      setSent(true)
    } catch (err) {
      const apiErr = toDisplayableApiError(err, 'No se pudo enviar el enlace.')
      setErrorMessage(apiErr.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={styles.container}
    >
      <Pressable onPress={() => router.back()} style={styles.backBtn}>
        <ArrowLeft size={20} color={colors.text.primary} />
        <Text style={styles.backText}>Volver a iniciar sesión</Text>
      </Pressable>

      <View style={styles.card}>
        {sent ? (
          <View style={styles.sentWrap}>
            <View style={styles.iconCircle}>
              <MailCheck size={36} color={colors.success.solid} />
            </View>
            <Text style={styles.title}>Revisa tu bandeja de correo</Text>
            <Text style={styles.subtitle}>
              Si existe una cuenta asociada a <Text style={styles.bold}>{email}</Text>, te enviamos
              un enlace desde <Text style={styles.bold}>contacto@domuscond.com</Text> para restablecer tu contraseña.
            </Text>
            <BigButton label="Volver al inicio de sesión" onPress={() => router.replace('/(auth)/login')} />
          </View>
        ) : (
          <>
            <Text style={styles.title}>Recuperar contraseña</Text>
            <Text style={styles.subtitle}>
              Te enviaremos un enlace seguro para que elijas una nueva contraseña sin llamar a soporte.
            </Text>

            {errorMessage ? (
              <View style={styles.errorBanner}>
                <Text style={styles.errorText}>{errorMessage}</Text>
              </View>
            ) : null}

            <View style={styles.inputRow}>
              <Mail size={18} color={colors.text.muted} />
              <TextInput
                testID="forgot-password-email-input"
                value={email}
                onChangeText={setEmail}
                autoCapitalize="none"
                keyboardType="email-address"
                placeholder="tucorreo@ejemplo.com"
                placeholderTextColor={colors.text.muted}
                style={styles.input}
              />
            </View>

            <BigButton
              testID="forgot-password-submit-button"
              label="Enviar enlace de recuperación"
              loading={loading}
              onPress={handleSubmit}
            />
          </>
        )}
      </View>
    </KeyboardAvoidingView>
  )
}

function createStyles(colors: AppColors) {
  return StyleSheet.create({
    fill: { flex: 1, width: '100%' },
  container: {
    flex: 1, width: '100%',
    backgroundColor: colors.surface.background,
    padding: spacing.xl,
    justifyContent: 'center',
    gap: spacing.lg
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    alignSelf: 'flex-start',
    paddingVertical: spacing.xs
  },
  backText: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.text.primary
  },
  card: {
    backgroundColor: colors.surface.card,
    borderRadius: radius.xl,
    padding: spacing.xl,
    borderWidth: 1,
    borderColor: colors.surface.border,
    gap: spacing.lg
  },
  sentWrap: {
    alignItems: 'center',
    gap: spacing.md
  },
  iconCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: colors.success.bg,
    alignItems: 'center',
    justifyContent: 'center'
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
    color: colors.text.primary
  },
  subtitle: {
    fontSize: 14,
    color: colors.text.secondary,
    lineHeight: 21
  },
  bold: {
    fontWeight: '700',
    color: colors.text.primary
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
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface.background,
    borderWidth: 1.5,
    borderColor: colors.surface.border,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.md,
    minHeight: 54,
    gap: spacing.sm
  },
  input: {
    flex: 1,
    fontSize: 15,
    color: colors.text.primary
  }
})
}
