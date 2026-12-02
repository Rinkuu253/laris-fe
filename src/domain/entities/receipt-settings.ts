import { z } from 'zod'

/** Isi dan aturan struk. Nama, alamat, kontak, NPWP, dan logo ada di profil outlet. */
export const receiptSettingsSchema = z.object({
  printLogo: z.boolean().default(true),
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

export const defaultReceiptSettings: ReceiptSettings = receiptSettingsSchema.parse({})
