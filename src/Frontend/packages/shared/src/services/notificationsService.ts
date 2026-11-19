import { sharedApiClient } from '../apiClient'

export enum NotificationType {
  Announcement = 0,
  Poll = 1,
  Meeting = 2,
  ForumPost = 3,
  ForumComment = 4,
  PaymentReminder = 5,
  PaymentReceived = 6,
  IncidentUpdate = 7,
  Reservation = 8,
  SystemAlert = 9,
  General = 10
}

export enum NotificationPriority {
  Low = 0,
  Normal = 1,
  High = 2,
  Urgent = 3
}

export interface NotificationDto {
  id: string
  condominiumId: string
  userId: string
  unitId?: string
  type: NotificationType
  priority: NotificationPriority
  title: string
  message: string
  relatedEntityType?: string
  relatedEntityId?: string
  actionUrl?: string
  isRead: boolean
  readAt?: string
  createdAt: string
  expiresAt?: string
}

export interface NotificationSummaryDto {
  totalCount: number
  unreadCount: number
  recentNotifications: NotificationDto[]
}

export const formatRelativeTime = (dateString: string): string => {
  const date = new Date(dateString)
  const now = new Date()
  const diffMs = now.getTime() - date.getTime()
  const diffSec = Math.floor(diffMs / 1000)
  const diffMin = Math.floor(diffSec / 60)
  const diffHour = Math.floor(diffMin / 60)
  const diffDay = Math.floor(diffHour / 24)

  if (diffSec < 60) return 'Hace un momento'
  if (diffMin < 60) return `Hace ${diffMin} ${diffMin === 1 ? 'minuto' : 'minutos'}`
  if (diffHour < 24) return `Hace ${diffHour} ${diffHour === 1 ? 'hora' : 'horas'}`
  if (diffDay < 7) return `Hace ${diffDay} ${diffDay === 1 ? 'día' : 'días'}`

  return date.toLocaleDateString('es-MX', { day: 'numeric', month: 'short' })
}

export const notificationsService = {
  getNotificationSummary: async (
    userId: string,
    condominiumId: string,
    recentCount = 10
  ): Promise<NotificationSummaryDto> => {
    const response = await sharedApiClient.get<NotificationSummaryDto>(
      `/notifications/summary/user/${userId}/condominium/${condominiumId}?recentCount=${recentCount}`
    )
    return response.data
  },

  getUnreadCount: async (userId: string, condominiumId: string): Promise<number> => {
    const response = await sharedApiClient.get<number>(
      `/notifications/unread-count/user/${userId}/condominium/${condominiumId}`
    )
    return response.data
  },

  markAsRead: async (notificationId: string, userId: string): Promise<void> => {
    await sharedApiClient.post(`/notifications/${notificationId}/mark-read/user/${userId}`)
  },

  markAllAsRead: async (userId: string, condominiumId: string): Promise<number> => {
    const response = await sharedApiClient.post<number>(
      `/notifications/mark-all-read/user/${userId}/condominium/${condominiumId}`
    )
    return response.data
  }
}
