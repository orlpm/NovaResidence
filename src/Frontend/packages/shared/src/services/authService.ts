import { sharedApiClient } from '../apiClient'
import { normalizeUserRole, SharedAuthUser } from '../permissions'

interface WrappedResponse<T> {
  data?: T
  message?: string
}

export interface RegisterRequest {
  email: string
  password: string
  firstName: string
  lastName: string
  phoneNumber?: string
  role?: string
}

export interface RegisterResponse {
  userId: string
  email: string
  firstName: string
  lastName: string
  token: string
}

export interface LoginSessionResult {
  user: SharedAuthUser
  accessToken: string
  refreshToken: string
}

export const authService = {
  async login(email: string, password: string): Promise<LoginSessionResult> {
    const response = await sharedApiClient.post<Record<string, unknown>>('/auth/login', {
      email,
      password
    })

    const responseData = response.data as Record<string, any>
    const data = responseData.data || responseData
    const userData = data.User || data.user || data
    const normalizedDefaultRole =
      userData.DefaultRole ||
      userData.defaultRole ||
      data.defaultRole ||
      data.DefaultRole ||
      userData.Role ||
      userData.role
    const roleSource = normalizedDefaultRole || userData.Role || userData.role

    const user: SharedAuthUser = {
      id: userData.Id || userData.id || data.userId,
      email: userData.Email || userData.email || email,
      firstName: userData.FirstName || userData.firstName || '',
      lastName: userData.LastName || userData.lastName || '',
      role: normalizeUserRole(roleSource),
      defaultRole: normalizedDefaultRole,
      condominiumId: userData.CondominiumId || userData.condominiumId || data.condominiumId
    }

    return {
      user,
      accessToken: data.accessToken || data.AccessToken,
      refreshToken: data.refreshToken || data.RefreshToken
    }
  },

  async refresh(refreshToken: string): Promise<{ accessToken: string; refreshToken: string }> {
    const response = await sharedApiClient.post<Record<string, any>>('/auth/refresh', {
      refreshToken
    })
    const responseData = response.data
    const data = responseData.data || responseData
    return {
      accessToken: data.accessToken || data.AccessToken,
      refreshToken: data.refreshToken || data.RefreshToken
    }
  },

  async logout(refreshToken?: string | null, accessToken?: string | null): Promise<void> {
    if (!refreshToken) return
    await sharedApiClient.post(
      '/auth/logout',
      { refreshToken },
      {
        headers: {
          ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {})
        }
      }
    )
  },

  async register(request: RegisterRequest): Promise<WrappedResponse<RegisterResponse>> {
    const response = await sharedApiClient.post<WrappedResponse<RegisterResponse>>('/auth/register', request)
    return response.data
  },

  async forgotPassword(email: string): Promise<{ message?: string; Message?: string }> {
    const response = await sharedApiClient.post<{ message?: string; Message?: string }>(
      '/auth/forgot-password',
      { email }
    )
    return response.data
  },

  async confirmEmail(userId: string, token: string): Promise<{ message?: string }> {
    const response = await sharedApiClient.get<{ message?: string }>('/auth/confirm-email', {
      params: { userId, token }
    })
    return response.data
  },

  async resendEmailConfirmation(email: string): Promise<{ message?: string }> {
    const response = await sharedApiClient.post<{ message?: string }>(
      '/auth/resend-email-confirmation',
      { email }
    )
    return response.data
  },

  async resetPassword(userId: string, token: string, newPassword: string): Promise<{ message?: string }> {
    const response = await sharedApiClient.post<{ message?: string }>('/auth/reset-password', {
      userId,
      token,
      newPassword
    })
    return response.data
  }
}
