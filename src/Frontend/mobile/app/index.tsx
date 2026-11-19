import React, { useEffect } from 'react'
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { useAuthStore } from '../src/stores/authStore'
import { getHomeRouteForRole } from '../src/lib/roleRouting'
import { spacing, useThemeColors, type AppColors } from '../src/theme/tokens'

export default function IndexRedirectScreen() {
  const colors = useThemeColors()
  const styles = React.useMemo(() => createStyles(colors), [colors])

  const router = useRouter()
  const { isHydrated, isAuthenticated, user, isSubscriptionExpired } = useAuthStore()

  useEffect(() => {
    if (!isHydrated) return

    if (isSubscriptionExpired) {
      router.replace('/subscription-expired')
      return
    }

    if (!isAuthenticated || !user) {
      router.replace('/(auth)/login')
      return
    }

    router.replace(getHomeRouteForRole(user.role))
  }, [isHydrated, isAuthenticated, user, isSubscriptionExpired, router])

  return (
    <View style={styles.container}>
      <ActivityIndicator size="large" color={colors.brand[600]} />
      <Text style={styles.text}>Cargando tu espacio en DomusCond…</Text>
    </View>
  )
}

function createStyles(colors: AppColors) {
  return StyleSheet.create({
    fill: { flex: 1, width: '100%' },
  container: {
    flex: 1, width: '100%',
    backgroundColor: colors.surface.background,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md
  },
  text: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.text.secondary
  }
})
}
