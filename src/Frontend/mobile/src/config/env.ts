import { Platform } from 'react-native'

export type ApiEnvironment = 'local' | 'azure'

export const API_URLS = {
  azure: 'https://novaresidence-api.azurewebsites.net/api',
  localDefault: 'http://localhost:5001/api',
  localAndroidEmulator: 'http://10.0.2.2:5001/api'
} as const

export function getDefaultApiBaseUrl(env: ApiEnvironment = 'local'): string {
  const envUrl = process.env.EXPO_PUBLIC_API_URL
  if (envUrl && envUrl.trim().length > 0) {
    return envUrl.trim()
  }

  if (env === 'azure') {
    return API_URLS.azure
  }

  if (Platform.OS === 'android') {
    return API_URLS.localAndroidEmulator
  }

  return API_URLS.localDefault
}

export function resolveMediaUrl(fileUrl?: string | null, apiBaseUrl?: string): string | null {
  if (!fileUrl) return null
  if (fileUrl.startsWith('http://') || fileUrl.startsWith('https://')) {
    return fileUrl
  }
  const base = (apiBaseUrl || getDefaultApiBaseUrl()).replace(/\/api\/?$/, '')
  const normalizedPath = fileUrl.startsWith('/') ? fileUrl : `/${fileUrl}`
  return `${base}${normalizedPath}`
}
