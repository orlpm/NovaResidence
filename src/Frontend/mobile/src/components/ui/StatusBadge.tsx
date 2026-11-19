import React from 'react'
import { StyleSheet, Text, View, ViewStyle } from 'react-native'
import { radius, spacing, useThemeColors, type AppColors } from '../../theme/tokens'

export type StatusTone = 'success' | 'warning' | 'danger' | 'info' | 'neutral'

export interface StatusBadgeProps {
  label: string
  tone?: StatusTone
  size?: 'sm' | 'md'
  style?: ViewStyle
}

export function StatusBadge({ label, tone = 'neutral', size = 'md', style }: StatusBadgeProps) {
  const colors = useThemeColors()
  const styles = React.useMemo(() => createStyles(colors), [colors])

  const palette = getTonePalette(colors, tone)

  return (
    <View
      style={[
        styles.badge,
        size === 'sm' && styles.badgeSm,
        { backgroundColor: palette.bg, borderColor: palette.border },
        style
      ]}
    >
      <View style={[styles.dot, { backgroundColor: palette.dot }]} />
      <Text style={[styles.text, size === 'sm' && styles.textSm, { color: palette.text }]}>
        {label}
      </Text>
    </View>
  )
}

function getTonePalette(colors: AppColors, tone: StatusTone) {
  switch (tone) {
    case 'success':
      return {
        bg: colors.success.bg,
        border: colors.success.border,
        text: colors.success.text,
        dot: colors.success.solid
      }
    case 'warning':
      return {
        bg: colors.warning.bg,
        border: colors.warning.border,
        text: colors.warning.text,
        dot: colors.warning.solid
      }
    case 'danger':
      return {
        bg: colors.danger.bg,
        border: colors.danger.border,
        text: colors.danger.text,
        dot: colors.danger.solid
      }
    case 'info':
      return {
        bg: colors.info.bg,
        border: colors.info.border,
        text: colors.info.text,
        dot: colors.info.solid
      }
    case 'neutral':
    default:
      return {
        bg: colors.surface.elevated,
        border: colors.surface.border,
        text: colors.text.secondary,
        dot: colors.text.muted
      }
  }
}

function createStyles(colors: AppColors) {
  return StyleSheet.create({
    fill: { flex: 1, width: '100%' },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    paddingHorizontal: spacing.md,
    paddingVertical: 5,
    borderRadius: radius.full,
    borderWidth: 1,
    gap: 6
  },
  badgeSm: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 3
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4
  },
  text: {
    fontSize: 12,
    fontWeight: '700'
  },
  textSm: {
    fontSize: 11
  }
})
}
