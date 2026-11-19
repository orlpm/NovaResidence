import { sharedApiClient } from '../apiClient'

export interface ResidentDto {
  id: string
  firstName: string
  lastName: string
  email: string
  phoneNumber: string
  type: 'Owner' | 'Tenant' | 'FamilyMember' | 'Authorized'
  isRegistered: boolean
  isActive: boolean
  moveInDate?: string
  moveOutDate?: string
}

export interface ResidentWithUnitDto extends ResidentDto {
  unitId: string
  unitNumber: string
  buildingName: string
  condominiumId?: string
  buildingId?: string | null
}

export const residentService = {
  async getResidentsByUnit(unitId: string): Promise<ResidentDto[]> {
    const response = await sharedApiClient.get<{ success: boolean; data: ResidentDto[] }>(
      `/residents/unit/${unitId}`
    )
    return response.data.data || []
  },

  async getResidentsByCondominium(condominiumId: string): Promise<ResidentWithUnitDto[]> {
    const response = await sharedApiClient.get<{ success: boolean; data: ResidentWithUnitDto[] }>(
      `/residents/condominium/${condominiumId}`
    )
    return response.data.data || []
  },

  async getResidentById(id: string): Promise<ResidentDto> {
    const response = await sharedApiClient.get<{ success: boolean; data: ResidentDto }>(`/residents/${id}`)
    return response.data.data
  },

  async getResidentInfo(userId: string): Promise<ResidentWithUnitDto | null> {
    try {
      const response = await sharedApiClient.get<{ success: boolean; data: ResidentWithUnitDto }>(
        `/residents/by-user/${userId}`
      )
      return response.data.data
    } catch {
      return null
    }
  }
}
