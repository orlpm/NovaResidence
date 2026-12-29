import { ChargeListDto, ChargeStatus, FeeType } from '@novaresidence/shared'

export function residentPaysMaintenance(resident: {
  type?: string
  paysMaintenanceFees?: boolean
} | null | undefined) {
  if (!resident) return true
  if (resident.type === 'Owner') return true
  if (resident.type === 'Tenant') return resident.paysMaintenanceFees === true
  return false
}

export function chargesVisibleToResident<T extends { feeType: FeeType }>(
  charges: T[],
  resident: { type?: string; paysMaintenanceFees?: boolean } | null | undefined
) {
  if (residentPaysMaintenance(resident)) return charges
  return charges.filter(
    (charge) =>
      charge.feeType !== FeeType.MonthlyMaintenance && charge.feeType !== FeeType.LateFee
  )
}

export function payableCharges(charges: ChargeListDto[]) {
  return charges
    .filter(
      (charge) =>
        charge.balance > 0 &&
        charge.status !== ChargeStatus.Cancelled &&
        charge.status !== ChargeStatus.Forgiven
    )
    .sort((left, right) => {
      const overdue = Number(right.isOverdue) - Number(left.isOverdue)
      if (overdue !== 0) return overdue
      return new Date(left.dueDate).getTime() - new Date(right.dueDate).getTime()
    })
}
