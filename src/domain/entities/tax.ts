import { z } from 'zod'

export const taxNatureSchema = z.enum(['exclusive', 'inclusive'])
export type TaxNature = z.infer<typeof taxNatureSchema>

export const taxNatureLabel: Record<TaxNature, string> = {
  exclusive: 'Di Luar Harga Produk',
  inclusive: 'Sudah Termasuk Harga Produk',
}

/** ID khusus untuk item manual / Tagihan tambahan pada daftar produk kena pajak. */
export const MANUAL_TAX_PRODUCT_ID = 'manual'

export const taxRuleSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(1, 'Nama pajak wajib diisi').max(40),
  pct: z.number().min(0, 'Persentase tidak boleh negatif').max(100, 'Maksimal 100%'),
  nature: taxNatureSchema.default('exclusive'),
  active: z.boolean().default(true),
  /** Daftar ID MenuItem yang kena pajak ini, ditambah 'manual' untuk Tagihan tambahan. */
  productIds: z.array(z.string()).default([]),
  /** Biaya layanan (bukan pajak). Kosong di data lama: ditebak dari nama. */
  isService: z.boolean().optional(),
  /** Berlaku untuk semua menu, termasuk menu yang ditambahkan nanti. */
  appliesToAllItems: z.boolean().optional(),
})
export type TaxRule = z.infer<typeof taxRuleSchema>

export const taxRuleInputSchema = taxRuleSchema.omit({ id: true })
export type TaxRuleInput = z.infer<typeof taxRuleInputSchema>

export interface TaxLineBreakdown {
  taxId: string
  name: string
  pct: number
  amount: number
  included: boolean
  isService: boolean
}

export function isServiceTaxName(name: string): boolean {
  const low = name.toLowerCase()
  return low.includes('service') || low.includes('layanan')
}

/** Yang dikirim ke server saat membuat atau mengubah aturan pajak (kontrak /tax-rules). */
export interface TaxRuleSave {
  name: string
  pct: number
  nature: TaxNature
  active: boolean
  isService: boolean
  appliesToAllItems: boolean
  appliesToCustom: boolean
  menuItemIds: string[]
}

/** Bentuk simpan dari daftar produk yang dipilih di layar pajak. */
export function toTaxRuleSave(input: { name: string; pct: number; nature: TaxNature; active: boolean; isService?: boolean; productIds: string[] }, menuIds: string[]): TaxRuleSave {
  const picked = new Set(input.productIds)
  const all = menuIds.length > 0 && menuIds.every((id) => picked.has(id))
  return {
    name: input.name,
    pct: input.pct,
    nature: input.nature,
    active: input.active,
    isService: input.isService ?? isServiceTaxName(input.name),
    appliesToAllItems: all,
    appliesToCustom: picked.has(MANUAL_TAX_PRODUCT_ID),
    menuItemIds: all ? [] : menuIds.filter((id) => picked.has(id)),
  }
}
