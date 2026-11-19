export const lightColors = {
  brand: {
    50: '#f0f9ff',
    100: '#e0f2fe',
    200: '#bae6fd',
    500: '#0ea5e9',
    600: '#0284c7',
    700: '#0369a1',
    900: '#0c4a6e'
  },
  success: {
    bg: '#dcfce7',
    border: '#86efac',
    text: '#15803d',
    solid: '#16a34a',
    bright: '#22c55e'
  },
  warning: {
    bg: '#fef3c7',
    border: '#fde68a',
    text: '#b45309',
    solid: '#d97706'
  },
  danger: {
    bg: '#fee2e2',
    border: '#fca5a5',
    text: '#b91c1c',
    solid: '#dc2626',
    bright: '#ef4444'
  },
  info: {
    bg: '#e0f2fe',
    border: '#7dd3fc',
    text: '#0369a1',
    solid: '#0284c7'
  },
  surface: {
    background: '#f8fafc',
    card: '#ffffff',
    elevated: '#f1f5f9',
    border: '#e2e8f0',
    darkBg: '#0f172a',
    darkCard: '#1e293b',
    darkBorder: '#334155'
  },
  text: {
    primary: '#0f172a',
    secondary: '#475569',
    muted: '#64748b',
    inverse: '#ffffff'
  }
} as const

export const darkColors = {
  brand: {
    50: '#082f49',
    100: '#0c4a6e',
    200: '#075985',
    500: '#38bdf8',
    600: '#0ea5e9',
    700: '#7dd3fc',
    900: '#e0f2fe'
  },
  success: {
    bg: '#14532d',
    border: '#166534',
    text: '#bbf7d0',
    solid: '#16a34a',
    bright: '#22c55e'
  },
  warning: {
    bg: '#78350f',
    border: '#92400e',
    text: '#fde68a',
    solid: '#d97706'
  },
  danger: {
    bg: '#7f1d1d',
    border: '#991b1b',
    text: '#fecaca',
    solid: '#dc2626',
    bright: '#ef4444'
  },
  info: {
    bg: '#0c4a6e',
    border: '#075985',
    text: '#bae6fd',
    solid: '#0284c7'
  },
  surface: {
    background: '#0b1220',
    card: '#111827',
    elevated: '#1f2937',
    border: '#334155',
    darkBg: '#020617',
    darkCard: '#0f172a',
    darkBorder: '#1e293b'
  },
  text: {
    primary: '#f8fafc',
    secondary: '#cbd5e1',
    muted: '#94a3b8',
    inverse: '#ffffff'
  }
} as const

export type AppColors = {
  brand: Record<50 | 100 | 200 | 500 | 600 | 700 | 900, string>
  success: { bg: string; border: string; text: string; solid: string; bright: string }
  warning: { bg: string; border: string; text: string; solid: string }
  danger: { bg: string; border: string; text: string; solid: string; bright: string }
  info: { bg: string; border: string; text: string; solid: string }
  surface: {
    background: string
    card: string
    elevated: string
    border: string
    darkBg: string
    darkCard: string
    darkBorder: string
  }
  text: { primary: string; secondary: string; muted: string; inverse: string }
}
