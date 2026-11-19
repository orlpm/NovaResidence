import axios from 'axios'

export const DEFAULT_API_TIMEOUT_MS = 15000
export const COLD_START_API_TIMEOUT_MS = 45000

export interface DisplayableApiError extends Error {
  code?: string
  status?: number
  isTimeout?: boolean
  isNetworkError?: boolean
}

export function getApiErrorCode(error: unknown): string | undefined {
  if (!axios.isAxiosError(error)) {
    return undefined
  }

  const payload = error.response?.data as { code?: string } | undefined
  return typeof payload?.code === 'string' ? payload.code : undefined
}

export function isColdStartOrTimeoutError(error: unknown): boolean {
  if (!axios.isAxiosError(error)) return false
  return (
    error.code === 'ECONNABORTED' ||
    error.message.toLowerCase().includes('timeout') ||
    (error.code === 'ERR_NETWORK' && !error.response)
  )
}

export function getApiErrorMessage(error: unknown, fallback = 'No se pudo completar la solicitud.'): string {
  if (axios.isAxiosError(error)) {
    if (error.code === 'ECONNABORTED' || error.message.toLowerCase().includes('timeout')) {
      return 'El servidor está despertando o tardó demasiado. Inténtalo de nuevo en unos segundos.'
    }

    if (error.code === 'ERR_NETWORK' || !error.response) {
      return 'No se pudo conectar con el servidor. Verifica tu conexión o inténtalo de nuevo.'
    }

    const payload = error.response.data as
      | {
          message?: string
          Message?: string
          error?: string
          errors?: Record<string, string[] | string> | string[]
          Errors?: string[]
        }
      | undefined

    const directMessage = payload?.message || payload?.Message || payload?.error
    if (typeof directMessage === 'string' && directMessage.trim()) {
      return directMessage
    }

    const errorList = Array.isArray(payload?.errors)
      ? payload.errors
      : Array.isArray(payload?.Errors)
        ? payload.Errors
        : undefined

    if (errorList) {
      const firstArrayMessage = errorList.find((value) => typeof value === 'string' && value.trim())
      if (firstArrayMessage) {
        return firstArrayMessage
      }
    }

    const errorMap = payload?.errors && !Array.isArray(payload.errors) ? payload.errors : undefined
    if (errorMap && typeof errorMap === 'object') {
      const firstObjectMessage = Object.values(errorMap)
        .flat()
        .find((value) => typeof value === 'string' && value.trim())
      if (typeof firstObjectMessage === 'string') {
        return firstObjectMessage
      }
    }
  }

  if (error instanceof Error && error.message.trim()) {
    return error.message
  }

  return fallback
}

export function toDisplayableApiError(
  error: unknown,
  fallback = 'No se pudo completar la solicitud.'
): DisplayableApiError {
  const displayableError = new Error(getApiErrorMessage(error, fallback)) as DisplayableApiError
  if (axios.isAxiosError(error)) {
    displayableError.code = getApiErrorCode(error)
    displayableError.status = error.response?.status
    displayableError.isTimeout =
      error.code === 'ECONNABORTED' || error.message.toLowerCase().includes('timeout')
    displayableError.isNetworkError = error.code === 'ERR_NETWORK' || !error.response
  }

  return displayableError
}
