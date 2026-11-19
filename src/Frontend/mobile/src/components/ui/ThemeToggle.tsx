import React from 'react'
import { Pressable, StyleProp, ViewStyle } from 'react-native'
import { Moon, Sun } from 'lucide-react-native'
import { radius } from '../../theme/tokens'
import { useTheme, useThemeColors } from '../../theme/theme'

export function ThemeToggle({
  testID = 'theme-toggle-button',
  style
}: {
  testID?: string
  style?: StyleProp<ViewStyle>
}) {
  const { mode, toggle } = useTheme()
  const colors = useThemeColors()
  const Icon = mode === 'dark' ? Sun : Moon

  return (
    <Pressable
      testID={testID}
      nativeID={testID}
      accessibilityRole="button"
      accessibilityLabel={mode === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
      onPress={toggle}
      style={[
        {
          width: 40,
          height: 40,
          borderRadius: radius.full,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: colors.surface.elevated,
          borderWidth: 1,
          borderColor: colors.surface.border
        },
        style
      ]}
    >
      <Icon size={18} color={colors.text.primary} />
    </Pressable>
  )
}
