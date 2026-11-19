import { sharedApiClient } from '../apiClient'

export interface PushConfig {
  publicKey: string | null
}

export interface RegisterPushDeviceRequest {
  platform: 'web' | 'ios' | 'android'
  provider: 'webpush' | 'expo'
  token: string
  p256dh?: string
  authSecret?: string
}

function unwrap<T>(payload: T | { data?: T }): T {
  if (payload && typeof payload === 'object' && 'data' in payload && payload.data) {
    return payload.data
  }
  return payload as T
}

export const accountService = {
  async getPushConfig(): Promise<PushConfig> {
    const response = await sharedApiClient.get<PushConfig | { data?: PushConfig }>('/account/push/config')
    const data = unwrap(response.data)
    return { publicKey: data.publicKey || null }
  },

  async registerPushDevice(request: RegisterPushDeviceRequest): Promise<void> {
    await sharedApiClient.post('/account/push/devices', request)
  },

  async sendTestPush(): Promise<{ delivered: number; message: string }> {
    const response = await sharedApiClient.post<{ delivered?: number; message?: string } | { data?: { delivered?: number; message?: string } }>(
      '/account/push/test'
    )
    const data = unwrap(response.data)
    return {
      delivered: data.delivered ?? 0,
      message: data.message || 'Aviso enviado.'
    }
  },

  async deleteAccount(password: string, confirmation: string): Promise<void> {
    await sharedApiClient.post('/account/delete', { password, confirmation })
  }
}
