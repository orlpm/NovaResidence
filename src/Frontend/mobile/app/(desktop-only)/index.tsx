import React from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { Monitor, LogOut } from 'lucide-react-native'
import { useAuthStore } from '../../src/stores/authStore'
import { BigButton, StatusBadge } from '../../src/components/ui'
import { getRoleDisplayTitle } from '../../src/lib/roleRouting'
import { radius, spacing, useThemeColors, type AppColors } from '../../src/theme/tokens'

export default function DesktopOnlyScreen() {
  const colors = useThemeColors()
  const styles = React.useMemo(() => createStyles(colors), [colors])

  const router = useRouter()
  const { user, logout } = useAuthStore()

  const roleTitle = getRoleDisplayTitle(user?.role)
  const isAccountant = user?.role === 'accountant'

  const handleLogout = async () => {
    await logout()
    router.replace('/(auth)/login')
  }

  return (
    <View style={styles.container}>
      <View style={styles.card}>
        <View style={styles.iconCircle}>
          <Monitor size={40} color={colors.brand[600]} />
        </View>

        <StatusBadge label={`Perfil: ${roleTitle}`} tone="info" />

        <Text style={styles.title}>
          Hola {user?.firstName || roleTitle}, tu consola es de escritorio
        </Text>

        <Text style={styles.description}>
          {isAccountant
            ? 'Para garantizar precisión en estados financieros, conciliación de cargos masivos y reportes del periodo, el panel de Contabilidad está diseñado para utilizarse en computadora o tablet de pantalla completa.'
            : 'La consola de SuperAdmin para gestionar clientes de la plataforma, suscripciones, monitoreo y catálogo de permisos se opera desde la versión Web de escritorio.'}
        </Text>

        <View style={styles.urlBox}>
          <Text style={styles.urlLabel}>Abre en tu navegador de PC:</Text>
          <Text style={styles.urlValue}>https://novaresidence-api.azurewebsites.net</Text>
        </View>

        <BigButton
          testID="open-account-button"
          label="Cuenta, avisos y privacidad"
          variant="secondary"
          onPress={() => router.push('/account')}
          style={{ width: '100%' }}
        />
        <BigButton
          testID="desktop-only-logout-button"
          label="Cambiar de cuenta"
          variant="primary"
          icon={<LogOut size={18} color="#fff" />}
          onPress={handleLogout}
          style={{ width: '100%' }}
        />
      </View>
    </View>
  )
}

function createStyles(colors: AppColors) {
  return StyleSheet.create({
    fill: { flex: 1, width: '100%' },
  container: {
    flex: 1, width: '100%',
    backgroundColor: colors.surface.background,
    padding: spacing.xl,
    justifyContent: 'center'
  },
  card: {
    backgroundColor: colors.surface.card,
    borderRadius: radius.xl,
    padding: spacing.xxl,
    borderWidth: 1,
    borderColor: colors.surface.border,
    alignItems: 'center',
    gap: spacing.lg
  },
  iconCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: colors.brand[50],
    alignItems: 'center',
    justifyContent: 'center'
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
    color: colors.text.primary,
    textAlign: 'center'
  },
  description: {
    fontSize: 15,
    color: colors.text.secondary,
    textAlign: 'center',
    lineHeight: 22
  },
  urlBox: {
    width: '100%',
    backgroundColor: colors.surface.elevated,
    borderRadius: radius.lg,
    padding: spacing.lg,
    alignItems: 'center',
    gap: 4
  },
  urlLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.text.secondary
  },
  urlValue: {
    fontSize: 14,
    fontWeight: '800',
    color: colors.brand[700]
  }
})
}
