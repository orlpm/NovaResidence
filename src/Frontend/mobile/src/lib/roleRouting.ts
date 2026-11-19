import { NormalizedRole } from '@novaresidence/shared'

export function getHomeRouteForRole(role?: NormalizedRole | null): string {
  switch (role) {
    case 'resident':
      return '/(resident)'
    case 'security':
      return '/(security)'
    case 'maintenance':
    case 'cleaning':
    case 'provider':
      return '/(field)'
    case 'admin':
    case 'subadmin':
      return '/(admin)'
    case 'accountant':
    case 'superadmin':
      return '/(desktop-only)'
    default:
      return '/(resident)'
  }
}

export function getRoleDisplayTitle(role?: NormalizedRole | null): string {
  switch (role) {
    case 'resident':
      return 'Residente'
    case 'security':
      return 'Vigilancia en Caseta'
    case 'maintenance':
      return 'Mantenimiento de Campo'
    case 'cleaning':
      return 'Personal de Limpieza'
    case 'provider':
      return 'Proveedor Externo'
    case 'admin':
      return 'Administrador'
    case 'subadmin':
      return 'Sub-Administrador'
    case 'accountant':
      return 'Contador'
    case 'superadmin':
      return 'SuperAdmin de Plataforma'
    default:
      return 'Usuario'
  }
}
