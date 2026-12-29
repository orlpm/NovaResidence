import React, { useEffect, useRef } from 'react'
import { Stack, useRouter, useSegments } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { StyleSheet, View } from 'react-native'
import { useAuthStore } from '../src/stores/authStore'
import { ColdStartBanner } from '../src/components/ui'
import { getHomeRouteForRole } from '../src/lib/roleRouting'
import { requestPushAfterSignIn } from '../src/lib/pushRegistration'
import { ThemeProvider, useTheme, useThemeColors, type AppColors } from '../src/theme/tokens'
import { PrivacyGate } from '../src/components/privacy/PrivacyGate'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 30_000
    }
  }
})

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <QueryClientProvider client={queryClient}>
          <RootNavigator />
        </QueryClientProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  )
}

function RootNavigator() {
  const colors = useThemeColors()
  const { mode } = useTheme()
  const styles = React.useMemo(() => createStyles(colors), [colors])
  const router = useRouter()
  const segments = useSegments()
  const { isHydrated, isAuthenticated, user, isSubscriptionExpired, hydrate } = useAuthStore()
  const askedForPush = useRef(false)

  useEffect(() => {
    hydrate()
  }, [hydrate])

  useEffect(() => {
    if (!isHydrated || !isAuthenticated || !user || askedForPush.current) return
    const firstSegment = segments[0]
    if (!firstSegment || firstSegment === '(auth)' || firstSegment === 'subscription-expired') return
    askedForPush.current = true
    void requestPushAfterSignIn()
  }, [isHydrated, isAuthenticated, user, segments])

  useEffect(() => {
    if (!isHydrated) return

    const firstSegment = segments[0]
    const inAuthGroup = firstSegment === '(auth)'
    const inSubscriptionScreen = firstSegment === 'subscription-expired'

    if (isSubscriptionExpired && !inSubscriptionScreen) {
      router.replace('/subscription-expired')
      return
    }

    if (!isAuthenticated && !inAuthGroup && !inSubscriptionScreen) {
      router.replace('/(auth)/login')
      return
    }

    if (isAuthenticated && user && inAuthGroup) {
      router.replace(getHomeRouteForRole(user.role))
    }
  }, [isHydrated, isAuthenticated, user, isSubscriptionExpired, segments, router])

  return (
    <SafeAreaView testID={`app-root-${mode}`} style={styles.safeArea} edges={['top']}>
      <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
      <ColdStartBanner />
      <PrivacyGate />
      <View style={styles.container}>
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: colors.surface.background }
          }}
        />
      </View>
    </SafeAreaView>
  )
}

function createStyles(colors: AppColors) {
  return StyleSheet.create({
    safeArea: {
      flex: 1,
      width: '100%',
      backgroundColor: colors.surface.background
    },
    container: {
      flex: 1,
      width: '100%',
      minWidth: 0
    }
  })
}
