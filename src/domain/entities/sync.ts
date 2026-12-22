import type { AddonGroup, Category, MenuItem, SharedAddon } from './menu'
import type { Discount } from './discount'
import type { OutletProfile } from './outlet-profile'
import type { Employee } from './employee'
import type { ReceiptSettings } from './receipt-settings'
import type { Tenant } from './auth'
import type { DiningTable } from './table'
import type { PaymentSettings } from './payment-settings'
import type { Member, MemberSettings } from './member'

export type OutboxType = 'order.paid' | 'order.voided' | 'order.refunded' | 'shift.opened' | 'shift.closed' | 'member.created'
export type OutboxStatus = 'pending' | 'sent' | 'failed'

export interface OutboxEntry {
  id: string
  type: OutboxType
  entityId: string
  payload: unknown
  createdAt: string
  attempts: number
  nextAttemptAt: number
  status: OutboxStatus
  lastError?: string
}

export type PushResultStatus = 'ok' | 'duplicate' | 'conflict' | 'rejected'
export interface PushResult {
  id: string
  status: PushResultStatus
  reason?: string
}

export interface PullResult {
  cursor: string
  serverTime: string
  tenant: Tenant
  categories: Category[]
  menuItems: MenuItem[]
  employees: Employee[]
  receiptSettings: ReceiptSettings
  tables: DiningTable[]
  paymentSettings: PaymentSettings
  outletProfile: OutletProfile
  addons: SharedAddon[]
  addonGroups: AddonGroup[]
  discounts: Discount[]
  members: Member[]
  memberSettings: MemberSettings
  /** Order yang dibatalkan sejak cursor (dari area kelola atau perangkat lain). */
  voidedOrders?: { orderId: string; voidedAt: string; reason: string }[]
}
