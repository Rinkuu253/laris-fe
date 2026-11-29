import type { PaymentMethod } from './order'

export interface DashboardSummary {
  omzet: number
  trxCount: number
  avgTicket: number
  customAmount: number
  customShare: number
  deltaPct: number | null
  daily: { date: string; omzet: number }[]
  topItems: { name: string; qty: number; omzet: number; isCustom: boolean }[]
  /** dow: 0 Minggu .. 6 Sabtu */
  heatmap: { dow: number; hour: number; count: number }[]
  payments: { method: PaymentMethod; amount: number; count: number }[]
  review: {
    customCount: number
    customAmount: number
    priceChangedCount: number
    priceChangedDiff: number
    voidCount: number
    voidAmount: number
  }
  unsyncedDevices: { code: string; lastSyncAt: string | null }[]
}
