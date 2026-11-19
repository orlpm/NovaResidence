import { sharedApiClient } from '../apiClient'

export interface UserCondominiumDto {
  id: string
  name: string
  description: string | null
  address: string
  isActive: boolean
  totalBuildings: number
  totalUnits: number
  createdAt: string
  /** Present when the caller's membership is scoped to a tower/building (Option C). */
  buildingId?: string | null
  buildingName?: string | null
}

export interface UnitSummaryDto {
  id: string
  unitNumber: string
  floor: number
  area?: number
  bedrooms?: number
  bathrooms?: number
  hasOwner?: boolean
  hasRegisteredResident?: boolean
  totalResidents?: number
}

export interface BuildingDto {
  id: string
  name: string
  description?: string
  totalFloors: number
  startsAtGroundFloor: boolean
  totalUnits: number
  units: UnitSummaryDto[]
}

export interface CondominiumApiResponse {
  id: string
  name: string
  description: string | null
  address: {
    street: string
    city: string
    state: string
    postalCode: string
    country: string
    countryId?: string | null
    stateId?: string | null
  }
  isActive: boolean
  totalBuildings: number
  totalUnits: number
  createdAt: string
  buildings: BuildingDto[]
}

export interface CondominiumDetailDto {
  id: string
  name: string
  description: string | null
  address: string
  street: string
  city: string
  state: string
  stateId?: string | null
  postalCode: string
  country: string
  countryId?: string | null
  isActive: boolean
  totalBuildings: number
  totalUnits: number
  createdAt: string
  buildings: BuildingDto[]
}

export const condominiumService = {
  async getUserCondominiums(userId?: string): Promise<UserCondominiumDto[]> {
    const url = userId ? `/condominiums/user/${userId}` : '/condominiums'
    const response = await sharedApiClient.get<{ success: boolean; data: UserCondominiumDto[] }>(url)
    return response.data.data || []
  },

  async getAllCondominiums(userId?: string): Promise<UserCondominiumDto[]> {
    const url = userId ? `/condominiums?userId=${userId}` : '/condominiums'
    const response = await sharedApiClient.get<{ success: boolean; data: UserCondominiumDto[] }>(url)
    return response.data.data || []
  },

  async getCondominiumById(id: string): Promise<CondominiumDetailDto> {
    const response = await sharedApiClient.get<{ success: boolean; data: CondominiumApiResponse }>(
      `/condominiums/${id}`
    )
    const apiData = response.data.data

    return {
      id: apiData.id,
      name: apiData.name,
      description: apiData.description,
      address: `${apiData.address.street}, ${apiData.address.city}, ${apiData.address.state}`,
      street: apiData.address.street,
      city: apiData.address.city,
      state: apiData.address.state,
      stateId: apiData.address.stateId,
      postalCode: apiData.address.postalCode,
      country: apiData.address.country,
      countryId: apiData.address.countryId,
      isActive: apiData.isActive,
      totalBuildings: apiData.totalBuildings,
      totalUnits: apiData.totalUnits,
      createdAt: apiData.createdAt,
      buildings: apiData.buildings || []
    }
  }
}
