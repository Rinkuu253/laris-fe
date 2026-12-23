import type { AddonGroup, Category, MenuItem, SharedAddon } from './menu'
import type { PulledBill } from './bill'
import type { Discount } from './discount'
import type { OutletProfile } from './outlet-profile'
import type { Employee } from './employee'
import type { ReceiptSettings } from './receipt-settings'
import type { Tenant } from './auth'
import type { DiningTable } from './table'
import type { PaymentSettings } from './payment-settings'
import type { Member, MemberSettings, OrderMember } from './member'
import type { TaxRule } from './tax'
import type { Channel, OrderLine, OrderType } from './order'
import type { AppliedDiscount } from './discount'
import type { Role } from './employee'

export type OutboxType =
  | 'order.paid'
  | 'order.voided'
  | 'order.refunded'
  | 'shift.opened'
  | 'shift.closed'
  | 'shift.opening_cash_changed'
  | 'cash.recorded'
  | 'cash.removed'
  | 'attendance.clock_in'
  | 'attendance.clock_out'
  | 'saved_order.saved'
  | 'saved_order.closed'
  | 'bill.saved'
  | 'bill.cancelled'
  | 'member.created'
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
  /** Nomor struk pengganti dari server, bila nomor yang dikirim sudah dipakai order lain. */
  number?: string
}

export interface PullResult {
  cursor: string
  serverTime: string
  tenant: Tenant
  /** Tidak ada di mode lokal/demo. */
  device?: { code: string }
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
  /** Daftar lengkap aturan pajak; tidak ada di server lama. */
  taxRules?: TaxRule[]
  /** Tanpa cursor hanya yang open; dengan cursor yang berubah. */
  savedOrders?: PulledSavedOrder[]
  /** Open bill: tanpa cursor hanya yang belum dibayar; dengan cursor yang berubah. Tidak ada di server lama. */
  bills?: PulledBill[]
  /** Absensi hari bisnis ini + yang belum pulang, semua perangkat. */
  attendances?: PulledAttendance[]
  /** Urutan struk tertinggi per tanggal untuk kode perangkat ini. */
  receiptSequences?: { date: string; seq: number }[]
  /** Transaksi dari perangkat ini yang ditolak server dan belum tersimpan di sana. */
  rejectedEntries?: { id: string; reason: string | null }[]
}

export interface PulledSavedOrder {
  id: string
  customerName: string
  isMember: boolean
  savedAt: string
  lines: OrderLine[]
  orderType: OrderType
  channel: Channel | null
  table: string | null
  orderDiscount: AppliedDiscount | null
  member: OrderMember | null
  status: 'open' | 'loaded' | 'deleted'
}

export interface PulledAttendance {
  id: string
  employeeId: string
  employeeName: string
  role: Role
  businessDate: string
  clockInAt: string
  clockOutAt: string | null
}
