import { sharedApiClient } from '../apiClient'
import { appendFileToFormData, UploadableFile } from '../uploadLimits'

export enum FeeType {
  MonthlyMaintenance = 0,
  ExtraordinaryFee = 1,
  ParkingFee = 2,
  ReservationFee = 3,
  LateFee = 4,
  Fine = 5,
  Utility = 6,
  Insurance = 7,
  Other = 99
}

export enum ChargeStatus {
  Pending = 0,
  PartiallyPaid = 1,
  Paid = 2,
  Overdue = 3,
  Cancelled = 4,
  Forgiven = 5
}

export enum PaymentMethod {
  Cash = 0,
  BankTransfer = 1,
  CreditCard = 2,
  DebitCard = 3,
  Check = 4,
  SPEI = 5,
  PayPal = 6,
  Other = 99
}

export enum InvoiceStatus {
  Draft = 0,
  Issued = 1,
  PartiallyPaid = 2,
  Paid = 3,
  Cancelled = 4
}

export const feeTypeNames: Record<FeeType, string> = {
  [FeeType.MonthlyMaintenance]: 'Mantenimiento Mensual',
  [FeeType.ExtraordinaryFee]: 'Cuota Extraordinaria',
  [FeeType.ParkingFee]: 'Estacionamiento',
  [FeeType.ReservationFee]: 'Reservación',
  [FeeType.LateFee]: 'Recargo por Mora',
  [FeeType.Fine]: 'Penalización/Multa',
  [FeeType.Utility]: 'Servicios',
  [FeeType.Insurance]: 'Seguro',
  [FeeType.Other]: 'Otro'
}

export const chargeStatusNames: Record<ChargeStatus, string> = {
  [ChargeStatus.Pending]: 'Pendiente',
  [ChargeStatus.PartiallyPaid]: 'Parcialmente Pagado',
  [ChargeStatus.Paid]: 'Pagado',
  [ChargeStatus.Overdue]: 'Vencido',
  [ChargeStatus.Cancelled]: 'Cancelado',
  [ChargeStatus.Forgiven]: 'Condonado'
}

export const paymentMethodNames: Record<PaymentMethod, string> = {
  [PaymentMethod.Cash]: 'Efectivo',
  [PaymentMethod.BankTransfer]: 'Transferencia Bancaria',
  [PaymentMethod.CreditCard]: 'Tarjeta de Crédito',
  [PaymentMethod.DebitCard]: 'Tarjeta de Débito',
  [PaymentMethod.Check]: 'Cheque',
  [PaymentMethod.SPEI]: 'SPEI',
  [PaymentMethod.PayPal]: 'PayPal',
  [PaymentMethod.Other]: 'Otro'
}

export const invoiceStatusNames: Record<InvoiceStatus, string> = {
  [InvoiceStatus.Draft]: 'Borrador',
  [InvoiceStatus.Issued]: 'Emitida',
  [InvoiceStatus.PartiallyPaid]: 'Parcialmente Pagada',
  [InvoiceStatus.Paid]: 'Pagada',
  [InvoiceStatus.Cancelled]: 'Cancelada'
}

export interface PaymentDto {
  id: string
  amount: number
  paymentMethod: PaymentMethod
  paymentMethodName: string
  referenceNumber: string | null
  notes: string | null
  paymentDate: string
  isVerified: boolean
  verifiedAt: string | null
  isRefunded: boolean
  refundedAt: string | null
  refundReason: string | null
  proofImageUrl: string | null
  chargeId: string
  chargeConcept: string | null
  unitNumber: string | null
  buildingName: string | null
  condominiumId: string | null
  receiptNumber?: string | null
}

export interface ChargePaymentDto {
  id: string
  amount: number
  paymentMethod: PaymentMethod
  paymentMethodName: string
  referenceNumber: string | null
  paymentDate: string
  isVerified: boolean
  verifiedAt: string | null
  isRefunded: boolean
  proofImageUrl: string | null
  receiptNumber?: string | null
}

export interface ChargeListDto {
  id: string
  unitId: string
  unitNumber: string
  buildingName: string
  concept: string
  feeType: FeeType
  feeTypeName: string
  amount: number
  paidAmount: number
  balance: number
  status: ChargeStatus
  statusName: string
  isOverdue: boolean
  dueDate: string
  billingPeriodMonth: number
  billingPeriodYear: number
  createdAt: string
  hasUnverifiedPayments: boolean
  payments: ChargePaymentDto[]
}

export interface ChargeDetailDto extends ChargeListDto {
  condominiumId: string
  unitId: string
  residentId: string | null
  residentName: string | null
  description: string | null
  cancellationReason: string | null
  forgiveReason: string | null
  applyLateFee: boolean
  lateFeePercentage: number | null
  lateFeeAmount: number | null
  lateFeeAppliedAt: string | null
  createdAt: string
  payments: PaymentDto[]
}

export interface UnitBalanceDto {
  unitId: string
  unitNumber: string
  totalCharged: number
  totalPaid: number
  balance: number
  overdueAmount: number
  pendingCharges: number
}

export interface BillingSummaryDto {
  totalCharged: number
  totalCollected: number
  totalPending: number
  totalOverdue: number
  collectionRate: number
  chargesByType: { feeType: FeeType; feeTypeName: string; amount: number }[]
  paymentsByMethod: { paymentMethod: PaymentMethod; methodName: string; amount: number }[]
}

export interface FeeConfigurationDto {
  id: string
  name: string
  description: string | null
  feeType: FeeType
  feeTypeName: string
  defaultAmount: number
  isRecurring: boolean
  recurringDay: number | null
  dueDayOffset: number | null
  applyLateFee: boolean
  lateFeePercentage: number | null
  gracePeriodDays: number | null
  isActive: boolean
}

export interface CreateChargeRequest {
  condominiumId: string
  unitId: string
  concept: string
  feeType: FeeType
  amount: number
  dueDate: string
  billingPeriodMonth: number
  billingPeriodYear: number
  residentId?: string | null
  description?: string | null
  applyLateFee?: boolean
  lateFeePercentage?: number | null
}

export interface CreateBulkChargesRequest {
  condominiumId: string
  concept: string
  feeType: FeeType
  amount: number
  dueDate: string
  billingPeriodMonth: number
  billingPeriodYear: number
  applyLateFee?: boolean
  lateFeePercentage?: number | null
}

export interface CancelChargeRequest {
  reason: string
}

export interface ForgiveChargeRequest {
  reason: string
}

export interface RecordPaymentRequest {
  chargeId: string
  amount: number
  paymentMethod: PaymentMethod
  paymentDate?: string | null
  receivedById?: string | null
  referenceNumber?: string | null
  notes?: string | null
  proofImageUrl?: string | null
}

export interface RecordPaymentsBatchRequest {
  payments: { chargeId: string; amount: number }[]
  paymentMethod: PaymentMethod
  paymentDate?: string | null
  receivedById?: string | null
  referenceNumber?: string | null
  notes?: string | null
  proofImageUrl?: string | null
}

export interface VerifyPaymentRequest {
  verifiedById: string
}

export interface RefundPaymentRequest {
  reason: string
  refundedById: string
}

export const billingService = {
  async getCharge(id: string): Promise<ChargeDetailDto> {
    const response = await sharedApiClient.get<ChargeDetailDto>(`/billing/charges/${id}`)
    return response.data
  },

  async getCondominiumCharges(
    condominiumId: string,
    filters?: {
      month?: number
      year?: number
      status?: ChargeStatus
      feeType?: FeeType
    }
  ): Promise<ChargeListDto[]> {
    const params = new URLSearchParams()
    if (filters?.month !== undefined) params.append('month', filters.month.toString())
    if (filters?.year !== undefined) params.append('year', filters.year.toString())
    if (filters?.status !== undefined) params.append('status', filters.status.toString())
    if (filters?.feeType !== undefined) params.append('feeType', filters.feeType.toString())

    const query = params.toString() ? `?${params.toString()}` : ''
    const response = await sharedApiClient.get<ChargeListDto[]>(
      `/billing/charges/condominium/${condominiumId}${query}`
    )
    return response.data
  },

  async getUnitCharges(
    unitId: string,
    filters?: {
      month?: number
      year?: number
      status?: ChargeStatus
    }
  ): Promise<ChargeListDto[]> {
    const params = new URLSearchParams()
    if (filters?.month !== undefined) params.append('month', filters.month.toString())
    if (filters?.year !== undefined) params.append('year', filters.year.toString())
    if (filters?.status !== undefined) params.append('status', filters.status.toString())

    const query = params.toString() ? `?${params.toString()}` : ''
    const response = await sharedApiClient.get<ChargeListDto[]>(`/billing/charges/unit/${unitId}${query}`)
    return response.data
  },

  async getOverdueCharges(condominiumId: string): Promise<ChargeListDto[]> {
    const response = await sharedApiClient.get<ChargeListDto[]>(
      `/billing/charges/overdue/${condominiumId}`
    )
    return response.data
  },

  async createCharge(request: CreateChargeRequest): Promise<string> {
    const response = await sharedApiClient.post<string>('/billing/charges', request)
    return response.data
  },

  async cancelCharge(id: string, request: CancelChargeRequest): Promise<void> {
    await sharedApiClient.post(`/billing/charges/${id}/cancel`, request)
  },

  async forgiveCharge(id: string, request: ForgiveChargeRequest): Promise<void> {
    await sharedApiClient.post(`/billing/charges/${id}/forgive`, request)
  },

  async recordPayment(request: RecordPaymentRequest): Promise<string> {
    const response = await sharedApiClient.post<string>('/billing/payments', request)
    return response.data
  },

  async recordPaymentsBatch(request: RecordPaymentsBatchRequest): Promise<string[]> {
    const response = await sharedApiClient.post<string[]>('/billing/payments/batch', request)
    return response.data
  },

  async verifyPayment(id: string, request: VerifyPaymentRequest): Promise<void> {
    await sharedApiClient.post(`/billing/payments/${id}/verify`, request)
  },

  async refundPayment(id: string, request: RefundPaymentRequest): Promise<void> {
    await sharedApiClient.post(`/billing/payments/${id}/refund`, request)
  },

  async uploadPaymentProof(file: UploadableFile | Blob): Promise<string> {
    const formData = new FormData()
    appendFileToFormData(formData, 'file', file)
    const response = await sharedApiClient.post<string>('/billing/payments/upload-proof', formData)
    return response.data
  },

  async getPendingPayments(condominiumId: string): Promise<PaymentDto[]> {
    const response = await sharedApiClient.get<PaymentDto[]>(`/billing/payments/pending/${condominiumId}`)
    return response.data
  },

  async getUnitBalance(unitId: string): Promise<UnitBalanceDto> {
    const response = await sharedApiClient.get<UnitBalanceDto>(`/billing/balance/unit/${unitId}`)
    return response.data
  },

  async getCondominiumBalances(condominiumId: string): Promise<UnitBalanceDto[]> {
    const response = await sharedApiClient.get<UnitBalanceDto[]>(
      `/billing/balances/condominium/${condominiumId}`
    )
    return response.data
  },

  async getBillingSummary(
    condominiumId: string,
    month: number,
    year: number
  ): Promise<BillingSummaryDto> {
    const response = await sharedApiClient.get<BillingSummaryDto>(
      `/billing/summary/${condominiumId}?month=${month}&year=${year}`
    )
    return response.data
  }
}
