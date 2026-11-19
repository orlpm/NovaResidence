import { sharedApiClient } from '../apiClient'

export enum ReservationStatus {
  Pending = 0,
  Confirmed = 1,
  InProgress = 2,
  Rejected = 3,
  Cancelled = 4,
  Completed = 5,
  NoShow = 6
}

export const reservationStatusNames: Record<ReservationStatus, string> = {
  [ReservationStatus.Pending]: 'Pendiente',
  [ReservationStatus.Confirmed]: 'Confirmada',
  [ReservationStatus.InProgress]: 'En progreso',
  [ReservationStatus.Rejected]: 'Rechazada',
  [ReservationStatus.Cancelled]: 'Cancelada',
  [ReservationStatus.Completed]: 'Completada',
  [ReservationStatus.NoShow]: 'No Presentado'
}

export interface ReservationListDto {
  id: string
  amenityName: string
  unitNumber: string
  residentName: string
  reservationDate: string
  startTime: string
  endTime: string
  status: ReservationStatus
  statusName: string
  numberOfGuests: number
  totalCost: number | null
  createdAt: string
}

export const reservationService = {
  async getByUnit(unitId: string): Promise<ReservationListDto[]> {
    try {
      const response = await sharedApiClient.get<ReservationListDto[]>(`/reservations/unit/${unitId}`)
      return response.data || []
    } catch (error: any) {
      if (error.response?.status === 404) return []
      throw error
    }
  },

  async getByCondominium(condominiumId: string): Promise<ReservationListDto[]> {
    const response = await sharedApiClient.get<ReservationListDto[]>(
      `/reservations/condominium/${condominiumId}`
    )
    return response.data || []
  },

  async approve(id: string, approvedByUserId: string): Promise<void> {
    await sharedApiClient.post(`/reservations/${id}/approve`, { approvedByUserId })
  },

  async reject(id: string, rejectedByUserId: string, reason: string): Promise<void> {
    await sharedApiClient.post(`/reservations/${id}/reject`, { rejectedByUserId, reason })
  }
}
