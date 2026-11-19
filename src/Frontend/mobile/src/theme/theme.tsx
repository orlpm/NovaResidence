import React, { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { useColorScheme } from 'react-native'
import { secureStorage } from '../lib/secureStorage'
import { type AppColors, darkColors, lightColors } from './palettes'
export type { AppColors } from './palettes'

const STORAGE_KEY = 'domuscond.theme.v1'

export type ThemePreference = 'system' | 'light' | 'dark'
export type ThemeMode = 'light' | 'dark'

interface ThemeContextValue {
  colors: AppColors
  mode: ThemeMode
  preference: ThemePreference
  setPreference: (preference: ThemePreference) => void
  toggle: () => void
}

const ThemeContext = createContext<ThemeContextValue | null>(null)

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const systemScheme = useColorScheme()
  const [preference, setPreferenceState] = useState<ThemePreference>('light')

  useEffect(() => {
    secureStorage.getItem(STORAGE_KEY).then((saved) => {
      if (saved === 'light' || saved === 'dark' || saved === 'system') {
        setPreferenceState(saved)
      }
    })
  }, [])

  const setPreference = (next: ThemePreference) => {
    setPreferenceState(next)
    void secureStorage.setItem(STORAGE_KEY, next)
  }

  const mode: ThemeMode =
    preference === 'system' ? (systemScheme === 'dark' ? 'dark' : 'light') : preference

  const toggle = () => {
    setPreference(mode === 'dark' ? 'light' : 'dark')
  }

  const value = useMemo<ThemeContextValue>(
    () => ({
      colors: mode === 'dark' ? darkColors : lightColors,
      mode,
      preference,
      setPreference,
      toggle
    }),
    [mode, preference]
  )

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

export function useTheme(): ThemeContextValue {
  const context = useContext(ThemeContext)
  if (!context) {
    return {
      colors: lightColors,
      mode: 'light',
      preference: 'light',
      setPreference: () => undefined,
      toggle: () => undefined
    }
  }
  return context
}

export function useThemeColors(): AppColors {
  return useTheme().colors
}
