import { z } from 'zod'
import { idSchema, nonNegativeRupiah, rupiahSchema } from './common'
import { appliedDiscountSchema, type AppliedDiscount } from './discount'
import type { OrderMember } from './member'
import type { TaxLineBreakdown } from './tax'

export const orderTypeSchema = z.enum(['dine_in', 'take_away', 'online'])
export type OrderType = z.infer<typeof orderTypeSchema>
export const orderTypeLabel: Record<OrderType, string> = {
  dine_in: 'Makan di sini',
  take_away: 'Bawa pulang',
  online: 'Ojek online',
}

/** Kanal ojol. Diinput manual karena API GoFood/Grab/Shopee hanya untuk mitra resmi. */
export const channelSchema = z.enum(['gofood', 'grabfood', 'shopeefood'])
export type Channel = z.infer<typeof channelSchema>
export const channelLabel: Record<Channel, string> = { gofood: 'GoFood', grabfood: 'GrabFood', shopeefood: 'ShopeeFood' }

export const paymentMethodSchema = z.enum(['cash', 'qris', 'edc', 'ojol'])
export type PaymentMethod = z.infer<typeof paymentMethodSchema>
export const paymentMethodLabel: Record<PaymentMethod, string> = { cash: 'Tunai', qris: 'QRIS', edc: 'Kartu EDC', ojol: 'Ojol' }

export const lineAddonSchema = z.object({
  addonId: idSchema.nullable(),
  name: z.string().trim().min(1, 'Deskripsi wajib diisi').max(40),
  price: nonNegativeRupiah,
  isCustom: z.boolean(),
})
export type LineAddon = z.infer<typeof lineAddonSchema>

/** Baris keranjang/order. Nama dan harga disalin saat dijual. */
export const orderLineSchema = z.object({
  id: idSchema,
  menuItemId: idSchema.nullable(),
  isCustom: z.boolean(),
  name: z.string().trim().min(1).max(40),
  unitPrice: nonNegativeRupiah,
  /** Harga master saat itu, terisi untuk item menu. */
  menuPrice: nonNegativeRupiah.nullable(),
  qty: z.number().int().min(1),
  note: z.string().max(80).nullable(),
  addons: z.array(lineAddonSchema),
  /** Diskon baris (opsional). Order lama tidak punya kolom ini. */
  discount: appliedDiscountSchema.nullable().optional(),
})
export type OrderLine = z.infer<typeof orderLineSchema>

export const paymentSchema = z.object({
  id: idSchema,
  method: paymentMethodSchema,
  amount: nonNegativeRupiah,
  received: nonNegativeRupiah.nullable(),
  change: nonNegativeRupiah.nullable(),
  reference: z.string().max(40).nullable(),
})
export type Payment = z.infer<typeof paymentSchema>

export const totalsSchema = z.object({
  /** Jumlah baris (sudah dipotong diskon item) dikurangi diskon transaksi dan tukar poin. Sama dengan order.subtotal di server. */
  subtotal: nonNegativeRupiah,
  /** Potongan diskon transaksi. */
  discount: nonNegativeRupiah,
  /** Potongan dari poin member yang ditukar. Order lama tidak punya. */
  pointsDiscount: nonNegativeRupiah.optional(),
  /** Jumlah potongan diskon item (informasi; sudah termasuk di subtotal). */
  itemDiscount: nonNegativeRupiah,
  serviceCharge: nonNegativeRupiah,
  tax: nonNegativeRupiah,
  rounding: rupiahSchema,
  total: nonNegativeRupiah,
})
export type Totals = z.infer<typeof totalsSchema>

export type SyncStatus = 'local' | 'sent' | 'failed'

export interface PaidOrder extends Totals {
  id: string
  /** Harga menu sudah termasuk pajak; pajak tidak ditambahkan ke total. */
  taxIncluded: boolean
  number: string
  deviceId: string
  shiftId: string
  employeeId: string
  employeeName: string
  orderType: OrderType
  /** Wajib untuk pesanan online (ojol). */
  channel: Channel | null
  table: string | null
  lines: OrderLine[]
  /** Diskon transaksi yang dipakai (nama disalin). Order lama tidak punya. */
  orderDiscount?: AppliedDiscount | null
  /** Member pelanggan (opsional). Order lama tidak punya. */
  member?: OrderMember | null
  /** Poin yang didapat member dari order ini. */
  pointsEarned?: number
  /** Poin yang ditukar jadi potongan (`pointsDiscount`). */
  pointsRedeemed?: number
  /** Saldo poin member setelah order ini (perkiraan perangkat), untuk struk. */
  memberPointsTotal?: number
  /** Rincian pajak/biaya layanan yang diterapkan (dari Produk -> Pajak). */
  taxBreakdown?: TaxLineBreakdown[]
  payments: Payment[]
  createdAt: string
  paidAt: string
  syncStatus: SyncStatus
  /** Pesanan tersimpan asal order ini (opsional). Server menandai bila terbayar dua kali. */
  savedOrderId?: string | null
  /** Open bill yang dibayar lewat order ini dan baris bill yang tercakup. */
  bill?: { id: string; lineIds: string[] } | null
  /** Diisi saat order dibatalkan (void) dari area kelola; order batal tidak dihitung di laporan lokal. */
  voidedAt?: string | null
  voidReason?: string | null
  /** Mode lokal saja: siapa yang membatalkan (di server tercatat di order_events). */
  voidedBy?: string | null
  voidedByName?: string | null
}

/** Order yang masih dihitung di omzet dan laporan (belum dibatalkan). */
export const isCountable = (o: Pick<PaidOrder, 'voidedAt'>) => !o.voidedAt

/** Validasi isian item custom / add-on custom / ubah harga di kasir. */
export const customItemInputSchema = z.object({
  name: z.string().trim().min(1, 'Deskripsi wajib diisi').max(40, 'Maksimal 40 karakter'),
  price: z.number({ error: 'Harga wajib diisi' }).int().min(0, 'Harga tidak boleh negatif'),
  qty: z.number().int().min(1, 'Minimal 1').max(99),
})
export type CustomItemInput = z.infer<typeof customItemInputSchema>
