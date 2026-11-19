import axios, { AxiosInstance, AxiosRequestConfig, AxiosResponse, InternalAxiosRequestConfig } from 'axios'
import { COLD_START_API_TIMEOUT_MS, isColdStartOrTimeoutError } from './apiErrors'

export interface ApiClientConfig {
  baseURL: string
  timeoutMs?: number
  getAccessToken?: () => string | null | Promise<string | null>
  refreshAccessToken?: () => Promise<string | null>
  onUnauthorized?: () => void | Promise<void>
  onSubscriptionExpired?: (payload?: unknown) => void
  onColdStartDetected?: (active: boolean) => void
}

export const isLikelyJwt = (token?: string | null): token is string => {
  if (!token || typeof token !== 'string') return false
  const parts = token.split('.')
  return parts.length === 3 && parts.every((p) => p.length > 0)
}

export class SharedApiClient {
  private client: AxiosInstance
  private config: ApiClientConfig
  private refreshPromise: Promise<string | null> | null = null

  constructor(config: ApiClientConfig) {
    this.config = config
    this.client = axios.create({
      baseURL: config.baseURL,
      timeout: config.timeoutMs ?? COLD_START_API_TIMEOUT_MS,
      headers: {
        'Content-Type': 'application/json'
      }
    })

    this.setupInterceptors()
  }

  public setBaseURL(baseURL: string): void {
    this.config.baseURL = baseURL
    this.client.defaults.baseURL = baseURL
  }

  public getBaseURL(): string {
    return this.config.baseURL
  }

  public configure(partialConfig: Partial<ApiClientConfig>): void {
    this.config = { ...this.config, ...partialConfig }
    if (partialConfig.baseURL) {
      this.client.defaults.baseURL = partialConfig.baseURL
    }
    if (partialConfig.timeoutMs) {
      this.client.defaults.timeout = partialConfig.timeoutMs
    }
  }

  private setupInterceptors(): void {
    this.client.interceptors.request.use(
      async (reqConfig: InternalAxiosRequestConfig) => {
        if (typeof FormData !== 'undefined' && reqConfig.data instanceof FormData) {
          if (reqConfig.headers) {
            delete (reqConfig.headers as Record<string, unknown>)['Content-Type']
            delete (reqConfig.headers as Record<string, unknown>)['content-type']
          }
        }

        if (this.config.getAccessToken) {
          const accessToken = await this.config.getAccessToken()
          if (isLikelyJwt(accessToken)) {
            reqConfig.headers.Authorization = `Bearer ${accessToken}`
          } else if (accessToken) {
            await this.config.onUnauthorized?.()
          }
        }

        return reqConfig
      },
      (error) => Promise.reject(error)
    )

    this.client.interceptors.response.use(
      (response: AxiosResponse) => {
        this.config.onColdStartDetected?.(false)
        return response
      },
      async (error) => {
        const originalRequest = error.config as (InternalAxiosRequestConfig & {
          _retry?: boolean
          _coldStartRetried?: boolean
        }) | undefined

        // Handle 402 Payment Required — subscription expired
        if (error.response?.status === 402) {
          this.config.onColdStartDetected?.(false)
          this.config.onSubscriptionExpired?.(error.response.data)
          return Promise.reject(error)
        }

        // Handle cold start / network wakeup retry once for safe GET requests without logging out
        if (
          originalRequest &&
          !originalRequest._coldStartRetried &&
          isColdStartOrTimeoutError(error) &&
          (originalRequest.method || 'get').toLowerCase() === 'get'
        ) {
          originalRequest._coldStartRetried = true
          this.config.onColdStartDetected?.(true)
          try {
            const retryRes = await this.client({
              ...originalRequest,
              timeout: COLD_START_API_TIMEOUT_MS
            })
            this.config.onColdStartDetected?.(false)
            return retryRes
          } catch (retryError) {
            this.config.onColdStartDetected?.(false)
            return Promise.reject(retryError)
          }
        }

        this.config.onColdStartDetected?.(false)

        // Handle 401 token refresh
        if (
          error.response?.status === 401 &&
          originalRequest &&
          !originalRequest._retry &&
          this.config.refreshAccessToken
        ) {
          originalRequest._retry = true

          try {
            if (!this.refreshPromise) {
              this.refreshPromise = this.config.refreshAccessToken().finally(() => {
                this.refreshPromise = null
              })
            }

            const newToken = await this.refreshPromise
            if (!isLikelyJwt(newToken)) {
              await this.config.onUnauthorized?.()
              return Promise.reject(error)
            }

            originalRequest.headers.Authorization = `Bearer ${newToken}`
            return this.client(originalRequest)
          } catch (refreshError) {
            await this.config.onUnauthorized?.()
            return Promise.reject(refreshError)
          }
        }

        return Promise.reject(error)
      }
    )
  }

  get<T>(url: string, config: AxiosRequestConfig = {}) {
    return this.client.get<T>(url, config)
  }

  post<T>(url: string, data?: unknown, config: AxiosRequestConfig = {}) {
    return this.client.post<T>(url, data, config)
  }

  put<T>(url: string, data?: unknown, config: AxiosRequestConfig = {}) {
    return this.client.put<T>(url, data, config)
  }

  patch<T>(url: string, data?: unknown, config: AxiosRequestConfig = {}) {
    return this.client.patch<T>(url, data, config)
  }

  delete<T>(url: string, config: AxiosRequestConfig = {}) {
    return this.client.delete<T>(url, config)
  }
}

export const sharedApiClient = new SharedApiClient({
  baseURL: 'http://localhost:5001/api',
  timeoutMs: COLD_START_API_TIMEOUT_MS
})
