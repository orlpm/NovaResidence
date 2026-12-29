import { sharedApiClient } from '../apiClient'
import { appendFileToFormData, UploadableFile } from '../uploadLimits'

export enum IncidentType {
  Maintenance = 0,
  Plumbing = 1,
  Electrical = 2,
  Security = 3,
  Noise = 4,
  Parking = 5,
  CommonArea = 6,
  Cleaning = 7,
  Elevator = 8,
  HVAC = 9,
  Structural = 10,
  Pest = 11,
  Other = 99
}

export enum IncidentPriority {
  Low = 0,
  Medium = 1,
  High = 2,
  Urgent = 3
}

export enum IncidentStatus {
  Open = 0,
  Acknowledged = 1,
  InProgress = 2,
  Resolved = 3,
  Closed = 4,
  Cancelled = 5
}

export const incidentTypeNames: Record<IncidentType, string> = {
  [IncidentType.Maintenance]: 'Mantenimiento',
  [IncidentType.Plumbing]: 'Plomería',
  [IncidentType.Electrical]: 'Eléctrico',
  [IncidentType.Security]: 'Seguridad',
  [IncidentType.Noise]: 'Ruido',
  [IncidentType.Parking]: 'Estacionamiento',
  [IncidentType.CommonArea]: 'Áreas Comunes',
  [IncidentType.Cleaning]: 'Limpieza',
  [IncidentType.Elevator]: 'Elevador',
  [IncidentType.HVAC]: 'Clima',
  [IncidentType.Structural]: 'Estructural',
  [IncidentType.Pest]: 'Plagas',
  [IncidentType.Other]: 'Otro'
}

export const incidentPriorityNames: Record<IncidentPriority, string> = {
  [IncidentPriority.Low]: 'Baja',
  [IncidentPriority.Medium]: 'Media',
  [IncidentPriority.High]: 'Alta',
  [IncidentPriority.Urgent]: 'Urgente'
}

export const incidentStatusNames: Record<IncidentStatus, string> = {
  [IncidentStatus.Open]: 'Abierta',
  [IncidentStatus.Acknowledged]: 'Recibida',
  [IncidentStatus.InProgress]: 'En Progreso',
  [IncidentStatus.Resolved]: 'Resuelta',
  [IncidentStatus.Closed]: 'Cerrada',
  [IncidentStatus.Cancelled]: 'Cancelada'
}

export interface IncidentCommentDto {
  id: string
  userId: string
  userName: string
  content: string
  isInternal: boolean
  createdAt: string
}

export interface IncidentAttachmentDto {
  id: string
  fileName: string
  fileUrl: string
  contentType: string | null
  fileSize: number | null
  createdAt: string
}

export interface IncidentListDto {
  id: string
  title: string
  description?: string
  type: IncidentType
  typeName: string
  priority: IncidentPriority
  priorityName: string
  status: IncidentStatus
  statusName: string
  location?: string | null
  unitNumber: string | null
  reportedByName: string
  isReportedByResident: boolean
  reportedByRole: string
  assignedToName: string | null
  attachmentCount: number
  createdAt: string
  resolvedAt: string | null
  unitId?: string | null
  buildingId?: string | null
}

export interface IncidentDetailDto extends IncidentListDto {
  condominiumId: string
  unitId: string | null
  reportedById: string
  assignedToId: string | null
  description: string
  location: string | null
  resolutionNotes: string | null
  acknowledgedAt: string | null
  inProgressAt: string | null
  estimatedCompletionDate: string | null
  estimatedCost: number | null
  actualCost: number | null
  comments: IncidentCommentDto[]
  attachments: IncidentAttachmentDto[]
}

export interface CreateIncidentRequest {
  condominiumId: string
  reportedById: string
  title: string
  description: string
  type: IncidentType
  priority: IncidentPriority
  unitId?: string | null
  location?: string | null
  photoUrl?: string | null
}

export interface UpdateIncidentRequest {
  title: string
  description: string
  type: IncidentType
  priority: IncidentPriority
  location?: string | null
}

export interface AssignIncidentRequest {
  assigneeId: string
}

export interface ResolveIncidentRequest {
  resolvedById: string
  resolutionNotes: string
  actualCost?: number | null
  evidenceUrl?: string | null
}

export interface StepBackIncidentRequest {
  reason: string
}

export interface ReopenIncidentRequest {
  reason: string
}

export interface AddCommentRequest {
  userId: string
  content: string
  isInternal?: boolean
}

export const incidentService = {
  async getById(id: string): Promise<IncidentDetailDto> {
    const response = await sharedApiClient.get<IncidentDetailDto>(`/incidents/${id}`)
    return response.data
  },

  async getByCondominium(
    condominiumId: string,
    filters?: {
      status?: IncidentStatus
      type?: IncidentType
      priority?: IncidentPriority
    }
  ): Promise<IncidentListDto[]> {
    try {
      const params = new URLSearchParams()
      if (filters?.status !== undefined) params.append('status', filters.status.toString())
      if (filters?.type !== undefined) params.append('type', filters.type.toString())
      if (filters?.priority !== undefined) params.append('priority', filters.priority.toString())

      const query = params.toString() ? `?${params.toString()}` : ''
      const response = await sharedApiClient.get<IncidentListDto[]>(
        `/incidents/condominium/${condominiumId}${query}`
      )
      return response.data || []
    } catch (error: any) {
      if (error.response?.status === 404) {
        return []
      }
      throw error
    }
  },

  async getByUnit(unitId: string): Promise<IncidentListDto[]> {
    try {
      const response = await sharedApiClient.get<IncidentListDto[]>(`/incidents/unit/${unitId}`)
      return response.data || []
    } catch (error: any) {
      if (error.response?.status === 404) {
        return []
      }
      throw error
    }
  },

  async getMyIncidents(userId: string): Promise<IncidentListDto[]> {
    try {
      const response = await sharedApiClient.get<IncidentListDto[]>(`/incidents/my-incidents/${userId}`)
      return response.data || []
    } catch (error: any) {
      if (error.response?.status === 404) {
        return []
      }
      throw error
    }
  },

  async getAssignedIncidents(userId: string): Promise<IncidentListDto[]> {
    try {
      const response = await sharedApiClient.get<IncidentListDto[]>(`/incidents/assigned/${userId}`)
      return response.data || []
    } catch (error: any) {
      if (error.response?.status === 404) {
        return []
      }
      throw error
    }
  },

  async create(request: CreateIncidentRequest): Promise<string> {
    const response = await sharedApiClient.post<string>('/incidents', request)
    return response.data
  },

  async uploadPhoto(file: UploadableFile | Blob): Promise<string> {
    const formData = new FormData()
    appendFileToFormData(formData, 'file', file)
    const response = await sharedApiClient.post<string>('/incidents/upload-photo', formData)
    return response.data
  },

  async update(id: string, request: UpdateIncidentRequest): Promise<void> {
    await sharedApiClient.put(`/incidents/${id}`, request)
  },

  async delete(id: string): Promise<void> {
    await sharedApiClient.delete(`/incidents/${id}`)
  },

  async assign(id: string, request: AssignIncidentRequest): Promise<void> {
    await sharedApiClient.post(`/incidents/${id}/assign`, request)
  },

  async acknowledge(id: string): Promise<void> {
    await sharedApiClient.post(`/incidents/${id}/acknowledge`)
  },

  async startProgress(id: string): Promise<void> {
    await sharedApiClient.post(`/incidents/${id}/start-progress`)
  },

  async resolve(id: string, request: ResolveIncidentRequest): Promise<void> {
    await sharedApiClient.post(`/incidents/${id}/resolve`, request)
  },

  async close(id: string): Promise<void> {
    await sharedApiClient.post(`/incidents/${id}/close`)
  },

  async reopen(id: string, request: ReopenIncidentRequest): Promise<void> {
    await sharedApiClient.post(`/incidents/${id}/reopen`, request)
  },

  async stepBack(id: string, request: StepBackIncidentRequest): Promise<void> {
    await sharedApiClient.post(`/incidents/${id}/step-back`, request)
  },

  async addComment(id: string, request: AddCommentRequest): Promise<string> {
    const response = await sharedApiClient.post<string>(`/incidents/${id}/comments`, request)
    return response.data
  }
}
