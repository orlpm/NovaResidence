import { create } from 'zustand'
import {
  authService,
  condominiumService,
  isColdStartOrTimeoutError,
  PermissionCode,
  permissionService,
  residentService,
  ResidentWithUnitDto,
   sharedApiClient,
  SharedAuthUser,
  toDisplayableApiError,
  UserCondominiumDto
} from '@novaresidence/shared'
import { ApiEnvironment, getDefaultApiBaseUrl } from '../config/env'
import { secureStorage } from '../lib/secureStorage'

const STORAGE_KEYS = {
  SESSION: 'domuscond.auth.session.v1',
  API_ENV: 'domuscond.api.env.v1',
  ACTIVE_CONDO: 'domuscond.active.condo.v1'
} as const

interface PersistedSession {
  user: SharedAuthUser
  accessToken: string
  refreshToken: string
}

interface AuthStoreState {
  user: SharedAuthUser | null
  accessToken: string | null
  refreshToken: string | null
  isAuthenticated: boolean
  isHydrated: boolean
  isLoadingContext: boolean

  apiEnvironment: ApiEnvironment
  apiBaseUrl: string

  condominiums: UserCondominiumDto[]
  activeCondominiumId: string | null
  residentInfo: ResidentWithUnitDto | null
  permissions: string[]

  isColdStarting: boolean
  isSubscriptionExpired: boolean
  subscriptionDetail: { message?: string; planName?: string } | null

  hydrate: () => Promise<void>
  setApiEnvironment: (env: ApiEnvironment, customUrl?: string) => Promise<void>
  login: (email: string, password: string) => Promise<SharedAuthUser>
  logout: () => Promise<void>
  refreshContext: () => Promise<void>
  setActiveCondominiumId: (condominiumId: string) => Promise<void>
  clearSubscriptionExpired: () => void
  hasPermission: (code: PermissionCode) => boolean
  /** Active condo membership building scope (null = whole condominium). */
  getActiveBuildingScope: () => { buildingId: string | null; buildingName: string | null }
}

export const useAuthStore = create<AuthStoreState>((set, get) => {
  const configureHttp = (baseURL: string) => {
    sharedApiClient.configure({
      baseURL,
      getAccessToken: () => get().accessToken,
      refreshAccessToken: async () => {
        const currentRefreshToken = get().refreshToken
        if (!currentRefreshToken) {
          return null
        }
        try {
          const refreshed = await authService.refresh(currentRefreshToken)
          const currentUser = get().user
          if (currentUser && refreshed.accessToken) {
            set({
              accessToken: refreshed.accessToken,
              refreshToken: refreshed.refreshToken || currentRefreshToken
            })
            await secureStorage.setItem(
              STORAGE_KEYS.SESSION,
              JSON.stringify({
                user: currentUser,
                accessToken: refreshed.accessToken,
                refreshToken: refreshed.refreshToken || currentRefreshToken
              } satisfies PersistedSession)
            )
            return refreshed.accessToken
          }
          return null
        } catch (err) {
          // Never wipe session if the refresh failed due to Azure F1 cold start or transient network timeout
          if (isColdStartOrTimeoutError(err)) {
            set({ isColdStarting: true })
            return get().accessToken
          }
          return null
        }
      },
      onUnauthorized: async () => {
        await secureStorage.removeItem(STORAGE_KEYS.SESSION)
        set({
          user: null,
          accessToken: null,
          refreshToken: null,
          isAuthenticated: false,
          residentInfo: null,
          condominiums: [],
          permissions: []
        })
      },
      onSubscriptionExpired: (payload: any) => {
        set({
          isSubscriptionExpired: true,
          subscriptionDetail: {
            message:
              payload?.message ||
              payload?.Message ||
              'La suscripción del condominio se encuentra vencida o pendiente de reactivación.',
            planName: payload?.planName
          }
        })
      },
      onColdStartDetected: (active: boolean) => {
        set({ isColdStarting: active })
      }
    })
  }

  const initialBaseUrl = getDefaultApiBaseUrl('local')
  configureHttp(initialBaseUrl)

  return {
    user: null,
    accessToken: null,
    refreshToken: null,
    isAuthenticated: false,
    isHydrated: false,
    isLoadingContext: false,

    apiEnvironment: 'local',
    apiBaseUrl: initialBaseUrl,

    condominiums: [],
    activeCondominiumId: null,
    residentInfo: null,
    permissions: [],

    isColdStarting: false,
    isSubscriptionExpired: false,
    subscriptionDetail: null,

    hydrate: async () => {
      try {
        const savedEnv = (await secureStorage.getItem(STORAGE_KEYS.API_ENV)) as ApiEnvironment | null
        const env: ApiEnvironment = savedEnv === 'azure' ? 'azure' : 'local'
        const baseUrl = getDefaultApiBaseUrl(env)
        configureHttp(baseUrl)

        const savedCondo = await secureStorage.getItem(STORAGE_KEYS.ACTIVE_CONDO)
        const rawSession = await secureStorage.getItem(STORAGE_KEYS.SESSION)

        if (rawSession) {
          const parsed = JSON.parse(rawSession) as PersistedSession
          if (parsed?.user && parsed?.accessToken) {
            set({
              user: parsed.user,
              accessToken: parsed.accessToken,
              refreshToken: parsed.refreshToken,
              isAuthenticated: true,
              apiEnvironment: env,
              apiBaseUrl: baseUrl,
              activeCondominiumId: savedCondo || parsed.user.condominiumId || null,
              isHydrated: true
            })
            await get().refreshContext()
            return
          }
        }

        set({
          apiEnvironment: env,
          apiBaseUrl: baseUrl,
          isHydrated: true
        })
      } catch {
        set({ isHydrated: true })
      }
    },

    setApiEnvironment: async (env: ApiEnvironment, customUrl?: string) => {
      const nextUrl = customUrl?.trim() || getDefaultApiBaseUrl(env)
      await secureStorage.setItem(STORAGE_KEYS.API_ENV, env)
      configureHttp(nextUrl)
      set({
        apiEnvironment: env,
        apiBaseUrl: nextUrl
      })
    },

    login: async (email: string, password: string) => {
      set({ isSubscriptionExpired: false, subscriptionDetail: null })
      const timer = setTimeout(() => {
        set({ isColdStarting: true })
      }, 4500)

      try {
        const session = await authService.login(email.trim(), password)
        clearTimeout(timer)
        set({
          user: session.user,
          accessToken: session.accessToken,
          refreshToken: session.refreshToken,
          isAuthenticated: true,
          activeCondominiumId: session.user.condominiumId || null,
          isColdStarting: false
        })

        await secureStorage.setItem(STORAGE_KEYS.SESSION, JSON.stringify(session))
        await get().refreshContext()
        return session.user
      } catch (error: any) {
        clearTimeout(timer)
        set({ isColdStarting: false })
        if (error?.response?.status === 402) {
          set({
            isSubscriptionExpired: true,
            subscriptionDetail: {
              message:
                error?.response?.data?.message ||
                'La suscripción de tu condominio está vencida. Solicita al administrador reactivarla.'
            }
          })
        }
        throw toDisplayableApiError(error, 'Correo o contraseña incorrectos')
      }
    },

    logout: async () => {
      const { refreshToken, accessToken } = get()
      try {
        await authService.logout(refreshToken, accessToken)
      } catch {
        // Ignore network errors during logout
      } finally {
        permissionService.clearAllCache()
        await secureStorage.removeItem(STORAGE_KEYS.SESSION)
        await secureStorage.removeItem(STORAGE_KEYS.ACTIVE_CONDO)
        set({
          user: null,
          accessToken: null,
          refreshToken: null,
          isAuthenticated: false,
          condominiums: [],
          activeCondominiumId: null,
          residentInfo: null,
          permissions: [],
          isSubscriptionExpired: false,
          subscriptionDetail: null
        })
      }
    },

    refreshContext: async () => {
      const { user, activeCondominiumId } = get()
      if (!user) return

      set({ isLoadingContext: true })
      try {
        let resolvedCondoId = activeCondominiumId || user.condominiumId || null
        let residentInfo: ResidentWithUnitDto | null = null
        let condos: UserCondominiumDto[] = []

        if (user.role === 'resident') {
          residentInfo = await residentService.getResidentInfo(user.id)
          if (residentInfo?.condominiumId) {
            resolvedCondoId = residentInfo.condominiumId
          }
        }

        try {
          condos = await condominiumService.getUserCondominiums(user.id)
          if (condos.length === 0) {
            condos = await condominiumService.getAllCondominiums(user.id)
          }
        } catch {
          // Non-fatal if role doesn't list all condominiums
        }

        if (!resolvedCondoId && condos.length > 0) {
          resolvedCondoId = condos[0].id
        }

        let userPermissions: string[] = []
        try {
          userPermissions = await permissionService.getUserPermissions(
            user.id,
            resolvedCondoId || undefined
          )
        } catch {
          userPermissions = []
        }

        set({
          residentInfo,
          condominiums: condos,
          activeCondominiumId: resolvedCondoId,
          permissions: userPermissions,
          isLoadingContext: false
        })
      } catch {
        set({ isLoadingContext: false })
      }
    },

    setActiveCondominiumId: async (condominiumId: string) => {
      const { user } = get()
      await secureStorage.setItem(STORAGE_KEYS.ACTIVE_CONDO, condominiumId)
      set({ activeCondominiumId: condominiumId })
      if (user) {
        try {
          const perms = await permissionService.getUserPermissions(user.id, condominiumId)
          set({ permissions: perms })
        } catch {
          // Keep current permissions on error
        }
      }
    },

    clearSubscriptionExpired: () => {
      set({ isSubscriptionExpired: false, subscriptionDetail: null })
    },

    hasPermission: (code: PermissionCode) => {
      const { user, permissions } = get()
      if (!user) return false
      if (user.role === 'superadmin' || user.role === 'admin') return true
      return permissions.includes(code)
    },

    getActiveBuildingScope: () => {
      const { condominiums, activeCondominiumId } = get()
      const active =
        condominiums.find((c) => c.id === activeCondominiumId) || condominiums[0] || null
      return {
        buildingId: active?.buildingId || null,
        buildingName: active?.buildingName || null
      }
    }
  }
})
