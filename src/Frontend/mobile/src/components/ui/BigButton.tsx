import React from 'react'
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
  ViewStyle,
  TextStyle
} from 'react-native'
import { radius, spacing, touchTargets, useThemeColors, type AppColors } from '../../theme/tokens'
import { haptics } from '../../lib/haptics'

export type BigButtonVariant = 'primary' | 'success' | 'danger' | 'secondary' | 'outline' | 'ghost'

export interface BigButtonProps {
  label: string
  sublabel?: string
  onPress: () => void
  variant?: BigButtonVariant
  icon?: React.ReactNode
  loading?: boolean
  disabled?: boolean
  tactical?: boolean
  style?: ViewStyle
  textStyle?: TextStyle
  testID?: string
}

export function BigButton({
  label,
  sublabel,
  onPress,
  variant = 'primary',
  icon,
  loading = false,
  disabled = false,
  tactical = false,
  style,
  textStyle,
  testID
}: BigButtonProps) {
  const colors = useThemeColors()
  const styles = React.useMemo(() => createStyles(colors), [colors])

  const isDisabled = disabled || loading

  const handlePress = () => {
    if (isDisabled) return
    if (variant === 'success' || variant === 'danger' || tactical) {
      haptics.medium()
    } else {
      haptics.light()
    }
    onPress()
  }

  const variantStyles = getVariantStyles(colors, variant)

  return (
    <Pressable
      testID={testID}
      nativeID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={isDisabled}
      onPress={handlePress}
      style={({ pressed }) => [
        styles.base,
        tactical && styles.tactical,
        variantStyles.container,
        pressed && !isDisabled && styles.pressed,
        isDisabled && styles.disabled,
        style
      ]}
    >
      {loading ? (
        <ActivityIndicator color={variantStyles.spinnerColor} size="small" />
      ) : (
        <View style={styles.contentRow}>
          {icon ? <View style={styles.iconWrap}>{icon}</View> : null}
          <View style={styles.textWrap}>
            <Text
              style={[
                styles.label,
                tactical && styles.tacticalLabel,
                variantStyles.label,
                textStyle
              ]}
            >
              {label}
            </Text>
            {sublabel ? (
              <Text style={[styles.sublabel, variantStyles.sublabel]}>{sublabel}</Text>
            ) : null}
          </View>
        </View>
      )}
    </Pressable>
  )
}

function getVariantStyles(colors: AppColors, variant: BigButtonVariant) {
  switch (variant) {
    case 'success':
      return {
        container: { backgroundColor: colors.success.solid },
        label: { color: colors.text.inverse },
        sublabel: { color: '#dcfce7' },
        spinnerColor: '#ffffff'
      }
    case 'danger':
      return {
        container: { backgroundColor: colors.danger.solid },
        label: { color: colors.text.inverse },
        sublabel: { color: '#fee2e2' },
        spinnerColor: '#ffffff'
      }
    case 'secondary':
      return {
        container: { backgroundColor: colors.surface.elevated },
        label: { color: colors.text.primary },
        sublabel: { color: colors.text.secondary },
        spinnerColor: colors.text.primary
      }
    case 'outline':
      return {
        container: {
          backgroundColor: 'transparent',
          borderWidth: 1.5,
          borderColor: colors.brand[600]
        },
        label: { color: colors.brand[600] },
        sublabel: { color: colors.text.secondary },
        spinnerColor: colors.brand[600]
      }
    case 'ghost':
      return {
        container: { backgroundColor: 'transparent' },
        label: { color: colors.text.secondary },
        sublabel: { color: colors.text.muted },
        spinnerColor: colors.text.secondary
      }
    case 'primary':
    default:
      return {
        container: { backgroundColor: colors.brand[600] },
        label: { color: colors.text.inverse },
        sublabel: { color: colors.brand[100] },
        spinnerColor: '#ffffff'
      }
  }
}

function createStyles(colors: AppColors) {
  return StyleSheet.create({
    fill: { flex: 1, width: '100%' },
  base: {
    width: '100%',
    maxWidth: '100%',
    minHeight: touchTargets.minButtonHeight,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
    justifyContent: 'center',
    alignItems: 'center'
  },
  tactical: {
    minHeight: touchTargets.tacticalButtonHeight,
    borderRadius: radius.xl
  },
  pressed: {
    opacity: 0.88,
    transform: [{ scale: 0.99 }]
  },
  disabled: {
    opacity: 0.5
  },
  contentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm
  },
  iconWrap: {
    marginRight: spacing.xs
  },
  textWrap: {
    alignItems: 'center'
  },
  label: {
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: 0.2
  },
  tacticalLabel: {
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: 0.5
  },
  sublabel: {
    fontSize: 12,
    marginTop: 2,
    fontWeight: '500'
  }
})
}
