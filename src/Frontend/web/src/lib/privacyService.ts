import { apiClient } from './apiClient'

export interface PrivacySection {
  title: string
  paragraphs: string[]
  items: string[]
}

export interface PrivacyNotice {
  key: string
  audience: string
  audienceLabel: string
  version: string
  effectiveDate: string
  title: string
  summary: string
  sections: PrivacySection[]
  secondaryPurposeLabel: string
  contentHash: string
}

export interface PrivacyAcceptance {
  signerName: string
  version: string
  acceptsSecondaryPurposes: boolean
  channel: string
  acceptedAt: string
}

export interface PrivacyStatus {
  accepted: boolean
  notice: PrivacyNotice
  acceptance: PrivacyAcceptance | null
}

export const privacyService = {
  async getNotice(): Promise<PrivacyNotice> {
    const response = await apiClient.get<PrivacyNotice>('/privacy/notice')
    return response.data
  },

  async getStatus(): Promise<PrivacyStatus> {
    const response = await apiClient.get<PrivacyStatus>('/privacy/status')
    return response.data
  },

  async accept(notice: PrivacyNotice, signerName: string, acceptsSecondaryPurposes: boolean): Promise<PrivacyStatus> {
    const response = await apiClient.post<PrivacyStatus>('/privacy/accept', {
      noticeKey: notice.key,
      version: notice.version,
      accepted: true,
      signerName,
      acceptsSecondaryPurposes,
      channel: 'web'
    })
    return response.data
  }
}

export function formatPrivacyDate(value: string): string {
  const date = value.length === 10 ? new Date(`${value}T12:00:00`) : new Date(value)
  return date.toLocaleDateString('es-MX', { day: 'numeric', month: 'long', year: 'numeric' })
}
