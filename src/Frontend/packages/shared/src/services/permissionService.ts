import { sharedApiClient } from '../apiClient'
import { PermissionCode } from '../permissions'

export interface Permission {
  id: string
  code: string
  name: string
  description?: string
  category: string
  isSystem: boolean
  isActive: boolean
}

class SharedPermissionService {
  private permissionsCache: Map<string, string[]> = new Map()
  private cacheExpiration: Map<string, number> = new Map()
  private readonly CACHE_DURATION = 15 * 60 * 1000

  async getAllPermissions(): Promise<Permission[]> {
    const response = await sharedApiClient.get<Permission[]>('/permissions')
    return response.data
  }

  async getUserPermissions(userId: string, condominiumId?: string): Promise<string[]> {
    const cacheKey = `${userId}_${condominiumId || 'global'}`
    const cached = this.permissionsCache.get(cacheKey)
    const expiration = this.cacheExpiration.get(cacheKey)

    if (cached && expiration && Date.now() < expiration) {
      return cached
    }

    const params = condominiumId ? { condominiumId } : {}
    const response = await sharedApiClient.get<string[]>(`/permissions/user/${userId}`, { params })
    const permissions = response.data || []

    this.permissionsCache.set(cacheKey, permissions)
    this.cacheExpiration.set(cacheKey, Date.now() + this.CACHE_DURATION)

    return permissions
  }

  async hasPermission(
    userId: string,
    permissionCode: PermissionCode,
    condominiumId?: string
  ): Promise<boolean> {
    const userPermissions = await this.getUserPermissions(userId, condominiumId)
    return userPermissions.includes(permissionCode)
  }

  clearAllCache(): void {
    this.permissionsCache.clear()
    this.cacheExpiration.clear()
  }
}

export const permissionService = new SharedPermissionService()
