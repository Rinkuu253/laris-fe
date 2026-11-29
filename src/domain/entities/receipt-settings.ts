import { z } from 'zod'

export const receiptSettingsSchema = z.object({
  logoUrl: z.string().nullable().default(null),
  printLogo: z.boolean().default(true),
  name: z.string().trim().min(1, 'Nama kafe wajib diisi').max(32),
  address: z.string().max(96).default(''),
  contact: z.string().max(64).default(''),
  npwp: z.string().max(32).default(''),
  header: z.string().max(128).default(''),
  footer: z.string().max(160).default(''),
  serviceOn: z.boolean().default(false),
  servicePct: z.number().min(0).max(30).default(0),
  taxOn: z.boolean().default(false),
  taxType: z.enum(['PB1', 'PPN']).default('PB1'),
  taxPct: z.number().min(0).max(30).default(10),
  priceIncludesTax: z.boolean().default(false),
  roundTo100: z.boolean().default(false),
  showCashier: z.boolean().default(true),
  showOrderType: z.boolean().default(true),
  showAddons: z.boolean().default(true),
})
export type ReceiptSettings = z.infer<typeof receiptSettingsSchema>

export const defaultReceiptSettings: ReceiptSettings = receiptSettingsSchema.parse({ name: 'Kafe Saya' })
