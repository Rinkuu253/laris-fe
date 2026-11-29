import { z } from 'zod'
import { idSchema, nonNegativeRupiah, rupiahSchema } from './common'

export const orderTypeSchema = z.enum(['dine_in', 'take_away', 'online'])
export type OrderType = z.infer<typeof orderTypeSchema>
export const orderTypeLabel: Record<OrderType, string> = {
  dine_in: 'Makan di sini',
  take_away: 'Bawa pulang',
  online: 'Ojek online',
}

export const paymentMethodSchema = z.enum(['cash', 'qris', 'edc'])
export type PaymentMethod = z.infer<typeof paymentMethodSchema>
export const paymentMethodLabel: Record<PaymentMethod, string> = { cash: 'Tunai', qris: 'QRIS', edc: 'Kartu EDC' }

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
  subtotal: nonNegativeRupiah,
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
  table: string | null
  lines: OrderLine[]
  payments: Payment[]
  createdAt: string
  paidAt: string
  syncStatus: SyncStatus
}

/** Validasi isian item custom / add-on custom / ubah harga di kasir. */
export const customItemInputSchema = z.object({
  name: z.string().trim().min(1, 'Deskripsi wajib diisi').max(40, 'Maksimal 40 karakter'),
  price: z.number({ error: 'Harga wajib diisi' }).int().min(0, 'Harga tidak boleh negatif'),
  qty: z.number().int().min(1, 'Minimal 1').max(99),
})
export type CustomItemInput = z.infer<typeof customItemInputSchema>
