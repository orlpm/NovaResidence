import React from 'react'
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native'
import { radius, spacing, useThemeColors, type AppColors } from '../../theme/tokens'
import { useAuthStore } from '../../stores/authStore'

export function ColdStartBanner() {
  const colors = useThemeColors()
  const styles = React.useMemo(() => createStyles(colors), [colors])

  const isColdStarting = useAuthStore((s) => s.isColdStarting)

  if (!isColdStarting) return null

  return (
    <View style={styles.banner}>
      <ActivityIndicator size="small" color={colors.warning.text} />
      <View style={styles.textCol}>
        <Text style={styles.title}>Despertando servidor de DomusCond…</Text>
        <Text style={styles.subtitle}>
          El primer arranque puede tomar unos segundos. Tu sesión sigue segura.
        </Text>
      </View>
    </View>
  )
}

function createStyles(colors: AppColors) {
  return StyleSheet.create({
    fill: { flex: 1, width: '100%' },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.warning.bg,
    borderBottomWidth: 1,
    borderBottomColor: colors.warning.border,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    gap: spacing.md
  },
  textCol: {
    flex: 1
  },
  title: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.warning.text
  },
  subtitle: {
    fontSize: 11,
    color: colors.warning.text,
    borderRadius: radius.sm
  }
})
}
