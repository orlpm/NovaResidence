import { useAuthStore } from '../stores/authStore'

const API_ORIGIN = ((import.meta as any).env.VITE_API_URL || 'http://localhost:5001/api').replace(/\/api\/?$/, '')

/**
 * Turns a stored /uploads/... path into an absolute URL that img/href can load
 * with the current session (JWT in access_token query, only accepted on /uploads).
 */
export function toAuthenticatedUploadUrl(raw: string | null | undefined): string {
  if (!raw) return ''

  let absolute = raw
  if (raw.startsWith('/uploads')) {
    absolute = `${API_ORIGIN}${raw}`
  } else if (!/^https?:\/\//i.test(raw) && raw.includes('/uploads/')) {
    absolute = `${API_ORIGIN}${raw.startsWith('/') ? raw : `/${raw}`}`
  }

  try {
    const url = new URL(absolute)
    if (!url.pathname.includes('/uploads/')) return absolute

    const token = useAuthStore.getState().accessToken
    if (token) url.searchParams.set('access_token', token)
    return url.toString()
  } catch {
    return absolute
  }
}
