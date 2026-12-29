import { sharedApiClient } from '../apiClient'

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
    const response = await sharedApiClient.get<PrivacyNotice>('/privacy/notice')
    return response.data
  },

  async getStatus(): Promise<PrivacyStatus> {
    const response = await sharedApiClient.get<PrivacyStatus>('/privacy/status')
    return response.data
  },

  async accept(
    notice: PrivacyNotice,
    signerName: string,
    acceptsSecondaryPurposes: boolean,
    channel: 'ios' | 'android' | 'web'
  ): Promise<PrivacyStatus> {
    const response = await sharedApiClient.post<PrivacyStatus>('/privacy/accept', {
      noticeKey: notice.key,
      version: notice.version,
      accepted: true,
      signerName,
      acceptsSecondaryPurposes,
      channel
    })
    return response.data
  }
}
