import React, { useCallback, useState } from 'react'
import {
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View
} from 'react-native'
import { useFocusEffect, useRouter } from 'expo-router'
import { Bell, Trash2 } from 'lucide-react-native'
import { accountService, toDisplayableApiError } from '@novaresidence/shared'
import { useAuthStore } from '../src/stores/authStore'
import { BigButton } from '../src/components/ui'
import { enablePushOnThisDevice, getPushPermission } from '../src/lib/pushRegistration'
import { radius, spacing, useThemeColors, type AppColors } from '../src/theme/tokens'

export default function AccountScreen() {
  const colors = useThemeColors()
  const styles = React.useMemo(() => createStyles(colors), [colors])
  const router = useRouter()
  const { user, logout } = useAuthStore()

  const [pushMessage, setPushMessage] = useState<string | null>(null)
  const [pushError, setPushError] = useState<string | null>(null)
  const [pushEnabled, setPushEnabled] = useState(false)
  const [enablingPush, setEnablingPush] = useState(false)
  const [testingPush, setTestingPush] = useState(false)

  useFocusEffect(useCallback(() => {
    let active = true
    getPushPermission()
      .then((status) => {
        if (active) setPushEnabled(status === 'granted')
      })
      .catch(() => {
        if (active) setPushEnabled(false)
      })
    return () => {
      active = false
    }
  }, []))

  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [deleteStep, setDeleteStep] = useState<'password' | 'confirm'>('password')
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [deleting, setDeleting] = useState(false)

  const enablePush = async () => {
    setEnablingPush(true)
    setPushError(null)
    setPushMessage(null)
    try {
      const result = await enablePushOnThisDevice()
      if (result.ok) {
        setPushEnabled(true)
        setPushMessage(result.message)
      } else setPushError(result.message)
    } catch (error) {
      setPushError(toDisplayableApiError(error, 'No se pudieron activar los avisos').message)
    } finally {
      setEnablingPush(false)
    }
  }

  const sendTest = async () => {
    setTestingPush(true)
    setPushError(null)
    setPushMessage(null)
    try {
      const result = await accountService.sendTestPush()
      if (result.delivered > 0) setPushMessage(result.message)
      else setPushError(result.message)
    } catch (error) {
      setPushError(toDisplayableApiError(error, 'No se pudo enviar el aviso de prueba').message)
    } finally {
      setTestingPush(false)
    }
  }

  const deleteAccount = async () => {
    setDeleting(true)
    setDeleteError(null)
    try {
      await accountService.deleteAccount(password, confirmation.trim())
      await logout()
      router.replace('/(auth)/login')
    } catch (error) {
      setDeleteError(toDisplayableApiError(error, 'No se pudo borrar la cuenta').message)
    } finally {
      setDeleting(false)
    }
  }

  return (
    <ScrollView style={styles.fill} contentContainerStyle={styles.content}>
      <Text style={styles.kicker}>Cuenta de {user?.firstName || 'DomusCond'}</Text>
      <Text style={styles.title}>Avisos y privacidad</Text>
      <Text style={styles.lead}>
        Esta pantalla es la misma en el navegador, en iPhone y en Android. Aquí activas los avisos y, si quieres, borras tu cuenta.
      </Text>

      <View style={styles.card}>
        <View style={styles.cardTitleRow}>
          <Bell size={18} color={colors.brand[600]} />
          <Text style={styles.cardTitle}>Avisos</Text>
        </View>
        <Text style={styles.body}>
          {pushEnabled
            ? 'Este dispositivo ya puede recibir avisos de DomusCond.'
            : 'Al entrar te pedimos el permiso. Si no lo aceptaste, puedes activarlos aquí.'}
        </Text>
        {pushEnabled ? (
          <Text testID="account-push-enabled" style={styles.ok}>Ya están activados los avisos.</Text>
        ) : (
          <BigButton
            testID="account-enable-push"
            label="Activar avisos"
            variant="primary"
            loading={enablingPush}
            onPress={enablePush}
          />
        )}
        <BigButton
          testID="account-test-push"
          label="Enviar aviso de prueba"
          variant="secondary"
          loading={testingPush}
          onPress={sendTest}
        />
        {pushMessage ? (
          <Text testID="account-push-status" style={styles.ok}>{pushMessage}</Text>
        ) : null}
        {pushError ? (
          <Text testID="account-push-status" style={styles.error}>{pushError}</Text>
        ) : null}
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Aviso de privacidad</Text>
        <Text style={styles.body}>Consulta el aviso vigente y firma la versión que te corresponde.</Text>
        <BigButton
          testID="account-privacy"
          label="Ver aviso de privacidad"
          variant="secondary"
          onPress={() => router.push('/privacy')}
        />
      </View>

      <View style={styles.card}>
        <View style={styles.cardTitleRow}>
          <Trash2 size={18} color={colors.danger.solid} />
          <Text style={styles.cardTitle}>Borrar mi cuenta</Text>
        </View>
        <Text style={styles.body}>
          Se borran tu nombre, correo, teléfono, contraseña y los avisos de tus dispositivos. Dejas de poder entrar. Los cargos, visitas y incidencias del condominio se quedan, sin tus datos personales.
        </Text>
        {deleteStep === 'password' ? (
          <>
            <Text style={styles.label}>Contraseña</Text>
            <TextInput
              testID="account-delete-password"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              autoCapitalize="none"
              placeholder="Tu contraseña actual"
              placeholderTextColor={colors.text.muted}
              style={styles.input}
            />
            <BigButton
              testID="account-delete-continue"
              label="Continuar"
              variant="secondary"
              disabled={!password}
              onPress={() => {
                setDeleteError(null)
                setDeleteStep('confirm')
              }}
            />
          </>
        ) : (
          <>
            <Text style={styles.label}>Escribe ELIMINAR para confirmar</Text>
            <TextInput
              testID="account-delete-confirm"
              value={confirmation}
              onChangeText={setConfirmation}
              autoCapitalize="characters"
              autoCorrect={false}
              placeholder="ELIMINAR"
              placeholderTextColor={colors.text.muted}
              style={styles.input}
            />
            {deleteError ? (
              <Text testID="account-delete-error" style={styles.error}>{deleteError}</Text>
            ) : null}
            <BigButton
              testID="account-delete-button"
              label="Borrar mi cuenta"
              variant="danger"
              loading={deleting}
              disabled={confirmation.trim() !== 'ELIMINAR'}
              onPress={deleteAccount}
            />
            <BigButton
              testID="account-delete-back"
              label="Corregir contraseña"
              variant="ghost"
              disabled={deleting}
              onPress={() => {
                setDeleteError(null)
                setConfirmation('')
                setDeleteStep('password')
              }}
            />
          </>
        )}
      </View>

      <BigButton
        label="Volver"
        variant="ghost"
        onPress={() => router.back()}
      />
    </ScrollView>
  )
}

function createStyles(colors: AppColors) {
  return StyleSheet.create({
    fill: { flex: 1, width: '100%', backgroundColor: colors.surface.background },
    content: {
      width: '100%',
      maxWidth: 640,
      alignSelf: 'center',
      padding: spacing.xl,
      paddingBottom: 120,
      gap: spacing.lg
    },
    kicker: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.brand[600]
    },
    title: {
      fontSize: 28,
      fontWeight: '800',
      color: colors.text.primary
    },
    lead: {
      fontSize: 15,
      lineHeight: 22,
      color: colors.text.secondary
    },
    card: {
      width: '100%',
      backgroundColor: colors.surface.card,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: colors.surface.border,
      padding: spacing.lg,
      gap: spacing.md
    },
    cardTitleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm
    },
    cardTitle: {
      fontSize: 18,
      fontWeight: '800',
      color: colors.text.primary
    },
    body: {
      fontSize: 14,
      lineHeight: 21,
      color: colors.text.secondary
    },
    label: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.text.primary
    },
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
    ok: {
      fontSize: 14,
      lineHeight: 20,
      color: colors.success.solid
    },
    error: {
      fontSize: 14,
      lineHeight: 20,
      color: colors.danger.solid
    }
  })
}
