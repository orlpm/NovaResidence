import { sharedApiClient } from '../apiClient'

export interface StaffRoleAssignment {
  condominiumId: string
  role: string
}

export interface StaffUserItem {
  id: string
  email: string
  firstName: string
  lastName: string
  phoneNumber?: string
  defaultRole: string
  isActive: boolean
  assignedTasksCount: number
  createdAt?: string
  condominiumRoles: StaffRoleAssignment[]
}

export const userManagementService = {
  getStaffUsers: async (condominiumId?: string): Promise<StaffUserItem[]> => {
    const query = condominiumId ? `?condominiumId=${encodeURIComponent(condominiumId)}` : ''
    const response = await sharedApiClient.get<StaffUserItem[]>(`/auth/staff-users${query}`)
    return response.data || []
  }
}
