import { useWindowDimensions } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useThemeColors } from './theme'

export function useTabScreenOptions(variant: 'default' | 'tactical' = 'default') {
  const colors = useThemeColors()
  const insets = useSafeAreaInsets()
  const { width } = useWindowDimensions()
  const compact = width < 420
  const bottom = Math.max(insets.bottom, 8)
  const tactical = variant === 'tactical'

  return {
    headerShown: false as const,
    tabBarActiveTintColor: tactical ? '#38bdf8' : colors.brand[600],
    tabBarInactiveTintColor: tactical ? '#94a3b8' : colors.text.muted,
    tabBarStyle: {
      height: (compact ? 54 : 58) + bottom,
      paddingTop: 4,
      paddingBottom: bottom,
      backgroundColor: tactical ? colors.surface.darkBg : colors.surface.card,
      borderTopColor: tactical ? colors.surface.darkBorder : colors.surface.border
    },
    tabBarLabelStyle: {
      fontSize: compact ? 10 : 11,
      fontWeight: tactical ? ('800' as const) : ('700' as const)
    },
    tabBarItemStyle: {
      minWidth: 0,
      paddingHorizontal: 2
    }
  }
}
