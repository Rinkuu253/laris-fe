import type { Channel, PaymentMethod } from './order'

export interface DashboardSummary {
  omzet: number
  trxCount: number
  avgTicket: number
  customAmount: number
  customShare: number
  deltaPct: number | null
  daily: { date: string; omzet: number }[]
  /** Tidak ada di server lama. */
  itemsSold?: number
  hourly?: { hour: number; omzet: number; count: number }[]
  topItems: { name: string; qty: number; omzet: number; isCustom: boolean }[]
  /** dow: 0 Minggu .. 6 Sabtu */
  heatmap: { dow: number; hour: number; count: number }[]
  payments: { method: PaymentMethod; amount: number; count: number }[]
  /** Omzet ojol per kanal (tanpa pajak). */
  channels: { channel: Channel; amount: number; count: number }[]
  review: {
    customCount: number
    customAmount: number
    priceChangedCount: number
    priceChangedDiff: number
    voidCount: number
    voidAmount: number
    /** Jumlah potongan diskon item + transaksi. */
    discountTotal: number
  }
  unsyncedDevices: { code: string; lastSyncAt: string | null }[]
}
