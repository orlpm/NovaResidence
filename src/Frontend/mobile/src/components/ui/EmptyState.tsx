import React from 'react'
import { StyleSheet, Text, View, ViewStyle } from 'react-native'
import { radius, spacing, useThemeColors, type AppColors } from '../../theme/tokens'
import { BigButton } from './BigButton'

export interface EmptyStateProps {
  title: string
  description: string
  icon?: React.ReactNode
  actionLabel?: string
  onActionPress?: () => void
  style?: ViewStyle
}

export function EmptyState({
  title,
  description,
  icon,
  actionLabel,
  onActionPress,
  style
}: EmptyStateProps) {
  const colors = useThemeColors()
  const styles = React.useMemo(() => createStyles(colors), [colors])

  return (
    <View style={[styles.container, style]}>
      {icon ? <View style={styles.iconCircle}>{icon}</View> : null}
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.description}>{description}</Text>
      {actionLabel && onActionPress ? (
        <View style={styles.actionWrap}>
          <BigButton label={actionLabel} onPress={onActionPress} />
        </View>
      ) : null}
    </View>
  )
}

function createStyles(colors: AppColors) {
  return StyleSheet.create({
    fill: { flex: 1, width: '100%' },
  container: {
    backgroundColor: colors.surface.card,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.surface.border,
    paddingHorizontal: spacing.xxl,
    paddingVertical: spacing.xxxl,
    alignItems: 'center',
    justifyContent: 'center'
  },
  iconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.brand[50],
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.lg
  },
  title: {
    fontSize: 17,
    fontWeight: '700',
    color: colors.text.primary,
    textAlign: 'center',
    marginBottom: spacing.xs
  },
  description: {
    fontSize: 14,
    color: colors.text.secondary,
    textAlign: 'center',
    lineHeight: 20
  },
  actionWrap: {
    marginTop: spacing.xl,
    width: '100%'
  }
})
}
