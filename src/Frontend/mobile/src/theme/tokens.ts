import { lightColors } from './palettes'

export { ThemeProvider, useTheme, useThemeColors } from './theme'
export type { ThemeMode, ThemePreference } from './theme'
export type { AppColors } from './palettes'

/** Paleta clara estática. Las pantallas con tema usan useThemeColors(). */
export const colors = lightColors

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32
} as const

export const radius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  full: 9999
} as const

export const touchTargets = {
  minButtonHeight: 56,
  tacticalButtonHeight: 68
} as const
