import { sharedApiClient } from '../apiClient'
import { appendFileToFormData, UploadableFile } from '../uploadLimits'

export enum AnnouncementType {
  General = 0,
  Notice = 1,
  Circular = 2,
  MeetingMinutes = 3,
  Emergency = 4,
  Maintenance = 5
}

export enum AnnouncementPriority {
  Low = 0,
  Normal = 1,
  High = 2,
  Urgent = 3
}

export enum PollType {
  Survey = 0,
  Vote = 1,
  Election = 2
}

export enum PollStatus {
  Draft = 0,
  Active = 1,
  Closed = 2,
  Cancelled = 3
}

export enum MeetingType {
  Ordinary = 0,
  Extraordinary = 1,
  BoardMeeting = 2,
  CommitteeMeeting = 3
}

export enum MeetingStatus {
  Scheduled = 0,
  InProgress = 1,
  Completed = 2,
  Cancelled = 3
}

export enum AttendeeStatus {
  Invited = 0,
  Confirmed = 1,
  Declined = 2,
  Attended = 3,
  NoShow = 4
}

export enum ForumCategory {
  General = 0,
  Maintenance = 1,
  Security = 2,
  Events = 3,
  LostAndFound = 4,
  BuySellRent = 5,
  Suggestions = 6,
  Complaints = 7
}

export enum ForumPostStatus {
  Active = 0,
  Hidden = 1,
  Archived = 2
}

export const announcementTypeNames: Record<AnnouncementType, string> = {
  [AnnouncementType.General]: 'General',
  [AnnouncementType.Notice]: 'Aviso',
  [AnnouncementType.Circular]: 'Circular',
  [AnnouncementType.MeetingMinutes]: 'Acta de Reunión',
  [AnnouncementType.Emergency]: 'Emergencia',
  [AnnouncementType.Maintenance]: 'Mantenimiento'
}

export const announcementPriorityNames: Record<AnnouncementPriority, string> = {
  [AnnouncementPriority.Low]: 'Baja',
  [AnnouncementPriority.Normal]: 'Normal',
  [AnnouncementPriority.High]: 'Alta',
  [AnnouncementPriority.Urgent]: 'Urgente'
}

export const pollTypeNames: Record<PollType, string> = {
  [PollType.Survey]: 'Encuesta',
  [PollType.Vote]: 'Votación',
  [PollType.Election]: 'Elección'
}

export const pollStatusNames: Record<PollStatus, string> = {
  [PollStatus.Draft]: 'Borrador',
  [PollStatus.Active]: 'Activa',
  [PollStatus.Closed]: 'Cerrada',
  [PollStatus.Cancelled]: 'Cancelada'
}

export interface AnnouncementAttachmentDto {
  id: string
  fileName: string
  fileUrl: string
  contentType: string
  fileSize: number
}

export interface AnnouncementDto {
  id: string
  condominiumId: string
  title: string
  content: string
  type: AnnouncementType
  typeName: string
  priority: AnnouncementPriority
  priorityName: string
  isPublished: boolean
  publishedAt: string | null
  expiresAt: string | null
  meetingDate: string | null
  meetingLocation: string | null
  attachments: AnnouncementAttachmentDto[]
  isRead: boolean
  readAt: string | null
  createdAt: string
}

export interface PollOptionDto {
  id: string
  text: string
  displayOrder: number
  voteCount: number
  percentage: number
  votePercentage?: number
}

function normalizePoll(poll: PollDto): PollDto {
  return {
    ...poll,
    participationPercentage: poll.participationPercentage ?? 0,
    totalEligibleVoters: poll.totalEligibleVoters ?? 0,
    hasQuorum: poll.hasQuorum ?? false,
    hasVoted: poll.hasVoted ?? false,
    votedOptionIds: poll.votedOptionIds ?? [],
    options: (poll.options ?? []).map((option) => ({
      ...option,
      percentage: option.percentage ?? option.votePercentage ?? 0
    }))
  }
}

export interface PollDto {
  id: string
  condominiumId: string
  title: string
  description: string
  type: PollType
  typeName: string
  status: PollStatus
  statusName: string
  startDate: string
  endDate: string
  allowMultipleVotes: boolean
  isAnonymous: boolean
  requiresQuorum: boolean
  quorumPercentage: number | null
  totalVotes: number
  totalEligibleVoters: number
  participationPercentage: number
  hasQuorum: boolean
  options: PollOptionDto[]
  hasVoted: boolean
  votedOptionIds: string[]
  createdAt: string
}

export interface PagedList<T> {
  items: T[]
  pageNumber: number
  pageSize: number
  totalCount: number
  totalPages: number
  hasPrevious?: boolean
  hasNext?: boolean
  hasPreviousPage?: boolean
  hasNextPage?: boolean
}

export interface CreateAnnouncementRequest {
  condominiumId: string
  title: string
  content: string
  type: AnnouncementType
  priority: AnnouncementPriority
  expiresAt?: string | null
  meetingDate?: string | null
  meetingLocation?: string | null
  publishImmediately?: boolean
}

export interface CastVoteRequest {
  optionId: string
  unitId: string
  residentId?: string | null
}

export const communicationsService = {
  getAnnouncements: async (
    condominiumId: string,
    params?: {
      type?: AnnouncementType
      priority?: AnnouncementPriority
      isPublished?: boolean
      pageNumber?: number
      pageSize?: number
    }
  ): Promise<PagedList<AnnouncementDto>> => {
    const searchParams = new URLSearchParams()
    if (params?.type !== undefined) searchParams.append('type', params.type.toString())
    if (params?.isPublished !== undefined) searchParams.append('isPublished', params.isPublished.toString())
    if (params?.pageNumber) searchParams.append('page', params.pageNumber.toString())
    if (params?.pageSize) searchParams.append('pageSize', params.pageSize.toString())

    const queryString = searchParams.toString() ? `?${searchParams}` : ''
    const response = await sharedApiClient.get<PagedList<AnnouncementDto>>(
      `/communications/announcements/condominium/${condominiumId}${queryString}`
    )
    return response.data
  },

  getAnnouncementById: async (id: string): Promise<AnnouncementDto> => {
    const response = await sharedApiClient.get<AnnouncementDto>(`/communications/announcements/${id}`)
    return response.data
  },

  uploadAttachment: async (
    file: UploadableFile | Blob
  ): Promise<{ fileName: string; fileUrl: string; contentType: string; fileSize: number }> => {
    const formData = new FormData()
    appendFileToFormData(formData, 'file', file)
    const response = await sharedApiClient.post<{
      fileName: string
      fileUrl: string
      contentType: string
      fileSize: number
    }>('/communications/upload', formData)
    return response.data
  },

  createAnnouncement: async (request: CreateAnnouncementRequest): Promise<string> => {
    const response = await sharedApiClient.post<string>('/communications/announcements', request)
    return response.data
  },

  publishAnnouncement: async (id: string): Promise<void> => {
    await sharedApiClient.post(`/communications/announcements/${id}/publish`)
  },

  markAnnouncementAsRead: async (id: string, unitId: string, residentId: string): Promise<void> => {
    await sharedApiClient.post(`/communications/announcements/${id}/mark-read`, { unitId, residentId })
  },

  getPolls: async (
    condominiumId: string,
    params?: {
      status?: PollStatus
      type?: PollType
      pageNumber?: number
      pageSize?: number
    }
  ): Promise<PagedList<PollDto>> => {
    const searchParams = new URLSearchParams()
    if (params?.status !== undefined) searchParams.append('status', params.status.toString())
    if (params?.pageNumber) searchParams.append('page', params.pageNumber.toString())
    if (params?.pageSize) searchParams.append('pageSize', params.pageSize.toString())

    const queryString = searchParams.toString() ? `?${searchParams}` : ''
    const response = await sharedApiClient.get<PagedList<PollDto>>(
      `/communications/polls/condominium/${condominiumId}${queryString}`
    )
    return {
      ...response.data,
      items: (response.data.items || []).map(normalizePoll)
    }
  },

  hasUnitVoted: async (pollId: string, unitId: string): Promise<boolean> => {
    const response = await sharedApiClient.get<boolean>(
      `/communications/polls/${pollId}/has-voted/${unitId}`
    )
    return response.data === true
  },

  getPollById: async (id: string, unitId?: string): Promise<PollDto> => {
    const url = unitId
      ? `/communications/polls/${id}?unitId=${unitId}`
      : `/communications/polls/${id}`
    const response = await sharedApiClient.get<PollDto>(url)
    return normalizePoll(response.data)
  },

  castVote: async (pollId: string, request: CastVoteRequest): Promise<string> => {
    const response = await sharedApiClient.post<string>(`/communications/polls/${pollId}/vote`, request)
    return response.data
  }
}
