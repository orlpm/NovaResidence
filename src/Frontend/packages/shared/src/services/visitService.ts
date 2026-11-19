import { sharedApiClient } from '../apiClient'

export enum VisitType {
  Personal = 0,
  Delivery = 1,
  Service = 2,
  Contractor = 3,
  RealEstate = 4,
  Medical = 5,
  Other = 99
}

export enum VisitStatus {
  Pending = 0,
  Approved = 1,
  Rejected = 2,
  CheckedIn = 3,
  CheckedOut = 4,
  Cancelled = 5,
  Expired = 6
}

export const visitTypeNames: Record<VisitType, string> = {
  [VisitType.Personal]: 'Personal',
  [VisitType.Delivery]: 'Entrega/Delivery',
  [VisitType.Service]: 'Servicio',
  [VisitType.Contractor]: 'Contratista',
  [VisitType.RealEstate]: 'Inmobiliaria',
  [VisitType.Medical]: 'Médica',
  [VisitType.Other]: 'Otro'
}

export const visitStatusNames: Record<VisitStatus, string> = {
  [VisitStatus.Pending]: 'Pendiente',
  [VisitStatus.Approved]: 'Aprobada',
  [VisitStatus.Rejected]: 'Rechazada',
  [VisitStatus.CheckedIn]: 'En el sitio',
  [VisitStatus.CheckedOut]: 'Finalizada',
  [VisitStatus.Cancelled]: 'Cancelada',
  [VisitStatus.Expired]: 'Expirada'
}

export interface VisitListDto {
  id: string
  condominiumId: string
  unitId: string
  requestedById: string
  visitorName: string
  visitorPhone: string | null
  visitorCount: number
  vehiclePlate: string | null
  type: VisitType
  typeName: string
  status: VisitStatus
  statusName: string
  purpose: string | null
  expectedArrival: string
  expectedDeparture: string | null
  checkInAt: string | null
  checkOutAt: string | null
  createdAt: string
}

export interface VisitDetailDto extends VisitListDto {
  visitorIdentification: string | null
  visitorEmail: string | null
  vehicleDescription: string | null
  notes: string | null
  checkedInById: string | null
  checkedOutById: string | null
  approvedById: string | null
  approvedAt: string | null
  rejectedById: string | null
  rejectedAt: string | null
  rejectionReason: string | null
}

export interface CreateVisitRequest {
  condominiumId: string
  unitId: string
  requestedById: string
  visitorName: string
  type: VisitType
  expectedArrival: string
  expectedDeparture?: string | null
  visitorIdentification?: string | null
  visitorPhone?: string | null
  visitorEmail?: string | null
  visitorCount?: number
  vehiclePlate?: string | null
  vehicleDescription?: string | null
  purpose?: string | null
  notes?: string | null
  residentVehicleId?: string | null
}

export interface UpdateVisitRequest {
  visitorName: string
  type: VisitType
  expectedArrival: string
  expectedDeparture?: string | null
  visitorIdentification?: string | null
  visitorPhone?: string | null
  visitorEmail?: string | null
  visitorCount?: number
  vehiclePlate?: string | null
  vehicleDescription?: string | null
  purpose?: string | null
  notes?: string | null
  residentVehicleId?: string | null
}

export interface VisitAccessPassDto {
  visitId: string
  visitorName: string
  accessCode: string
  validFrom: string
  validUntil: string
  status: VisitStatus
  statusName: string
  isUsable: boolean
}

export interface VisitAccessScanDto {
  visitId: string
  visitorName: string
  visitorCount: number
  vehiclePlate: string | null
  unitNumber: string | null
  purpose: string | null
  expectedArrival: string
  expectedDeparture: string | null
  status: VisitStatus
  statusName: string
  canCheckIn: boolean
  canCheckOut: boolean
  message: string | null
}

export const visitService = {
  async getById(id: string): Promise<VisitDetailDto> {
    const response = await sharedApiClient.get<{ data: VisitDetailDto }>(`/visits/${id}`)
    return response.data.data
  },

  async getByCondominium(
    condominiumId: string,
    filters?: {
      status?: VisitStatus
      type?: VisitType
      fromDate?: string
      toDate?: string
    }
  ): Promise<VisitListDto[]> {
    try {
      const params = new URLSearchParams()
      if (filters?.status !== undefined) params.append('status', filters.status.toString())
      if (filters?.type !== undefined) params.append('type', filters.type.toString())
      if (filters?.fromDate) params.append('fromDate', filters.fromDate)
      if (filters?.toDate) params.append('toDate', filters.toDate)

      const query = params.toString() ? `?${params.toString()}` : ''
      const response = await sharedApiClient.get<{ data: VisitListDto[] }>(
        `/visits/condominium/${condominiumId}${query}`
      )
      return response.data.data || []
    } catch (error: any) {
      if (error.response?.status === 404) return []
      throw error
    }
  },

  async getByUnit(unitId: string): Promise<VisitListDto[]> {
    try {
      const response = await sharedApiClient.get<{ data: VisitListDto[] }>(`/visits/unit/${unitId}`)
      return response.data.data || []
    } catch (error: any) {
      if (error.response?.status === 404) return []
      throw error
    }
  },

  async getMyVisits(userId: string): Promise<VisitListDto[]> {
    try {
      const response = await sharedApiClient.get<{ data: VisitListDto[] }>(`/visits/my-visits/${userId}`)
      return response.data.data || []
    } catch (error: any) {
      if (error.response?.status === 404) return []
      throw error
    }
  },

  async getTodayVisits(condominiumId: string): Promise<VisitListDto[]> {
    try {
      const response = await sharedApiClient.get<{ data: VisitListDto[] }>(`/visits/today/${condominiumId}`)
      return response.data.data || []
    } catch (error: any) {
      if (error.response?.status === 404) return []
      throw error
    }
  },

  async create(request: CreateVisitRequest): Promise<string> {
    const response = await sharedApiClient.post<{ data: string }>('/visits', request)
    return response.data.data
  },

  async update(id: string, request: UpdateVisitRequest): Promise<void> {
    await sharedApiClient.put(`/visits/${id}`, request)
  },

  async approve(id: string, approvedById: string): Promise<void> {
    await sharedApiClient.post(`/visits/${id}/approve`, { approvedById })
  },

  async reject(id: string, rejectedById: string, reason?: string): Promise<void> {
    await sharedApiClient.post(`/visits/${id}/reject`, { rejectedById, reason })
  },

  async checkIn(id: string, securityGuardId: string): Promise<void> {
    await sharedApiClient.post(`/visits/${id}/check-in`, { securityGuardId })
  },

  async checkOut(id: string, securityGuardId: string): Promise<void> {
    await sharedApiClient.post(`/visits/${id}/check-out`, { securityGuardId })
  },

  async cancel(id: string): Promise<void> {
    await sharedApiClient.post(`/visits/${id}/cancel`)
  },

  async delete(id: string): Promise<void> {
    await sharedApiClient.delete(`/visits/${id}`)
  },

  async getAccessPass(id: string): Promise<VisitAccessPassDto> {
    const response = await sharedApiClient.get<{ data: VisitAccessPassDto }>(`/visits/${id}/access-pass`)
    return response.data.data
  },

  async scanAccessCode(code: string): Promise<VisitAccessScanDto> {
    const response = await sharedApiClient.post<{ data: VisitAccessScanDto }>('/visits/access/scan', { code })
    return response.data.data
  },

  async checkInWithAccessCode(code: string): Promise<VisitAccessScanDto> {
    const response = await sharedApiClient.post<{ data: VisitAccessScanDto }>('/visits/access/check-in', {
      code
    })
    return response.data.data
  },

  async checkOutWithAccessCode(code: string): Promise<VisitAccessScanDto> {
    const response = await sharedApiClient.post<{ data: VisitAccessScanDto }>('/visits/access/check-out', {
      code
    })
    return response.data.data
  }
}
