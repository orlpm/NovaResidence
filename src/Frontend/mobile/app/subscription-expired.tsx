import React from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { ShieldAlert, LogOut, RefreshCw } from 'lucide-react-native'
import { useAuthStore } from '../src/stores/authStore'
import { BigButton, StatusBadge } from '../src/components/ui'
import { radius, spacing, useThemeColors, type AppColors } from '../src/theme/tokens'

export default function SubscriptionExpiredScreen() {
  const colors = useThemeColors()
  const styles = React.useMemo(() => createStyles(colors), [colors])

  const router = useRouter()
  const { subscriptionDetail, clearSubscriptionExpired, logout, refreshContext, user } =
    useAuthStore()

  const isAdmin = user?.role === 'admin' || user?.role === 'subadmin'

  const handleRetry = async () => {
    clearSubscriptionExpired()
    await refreshContext()
    router.replace('/')
  }

  const handleLogout = async () => {
    clearSubscriptionExpired()
    await logout()
    router.replace('/(auth)/login')
  }

  return (
    <View style={styles.container}>
      <View style={styles.card}>
        <View style={styles.iconCircle}>
          <ShieldAlert size={40} color={colors.warning.solid} />
        </View>

        <StatusBadge label="Suscripción pendiente (HTTP 402)" tone="warning" />

        <Text style={styles.title}>Acceso temporalmente en pausa</Text>

        <Text style={styles.description}>
          {subscriptionDetail?.message ||
            'La suscripción de la plataforma DomusCond para este condominio necesita renovarse.'}
        </Text>

        <View style={styles.infoBox}>
          <Text style={styles.infoTitle}>
            {isAdmin ? '¿Cómo reactivar tu condominio?' : '¿Qué significa esto para ti?'}
          </Text>
          <Text style={styles.infoBody}>
            {isAdmin
              ? 'Ingresa desde tu computadora al portal web de DomusCond en la sección de Suscripción para renovar el plan Profesional o Empresarial. Tus datos, residentes y estados de cuenta están intactos.'
              : 'Tus recibos, pases e historial siguen resguardados. En cuanto la administración de tu condominio reactive el servicio, podrás volver a entrar de inmediato.'}
          </Text>
        </View>

        <View style={styles.actions}>
          <BigButton
            label="Ya se reactivó, volver a intentar"
            icon={<RefreshCw size={18} color="#fff" />}
            onPress={handleRetry}
          />
          <BigButton
            label="Cerrar sesión o cambiar cuenta"
            variant="secondary"
            icon={<LogOut size={18} color={colors.text.primary} />}
            onPress={handleLogout}
          />
        </View>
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
    backgroundColor: colors.warning.bg,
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
  infoBox: {
    width: '100%',
    backgroundColor: colors.surface.elevated,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.xs
  },
  infoTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.text.primary
  },
  infoBody: {
    fontSize: 13,
    color: colors.text.secondary,
    lineHeight: 19
  },
  actions: {
    width: '100%',
    gap: spacing.md,
    marginTop: spacing.sm
  }
})
}
