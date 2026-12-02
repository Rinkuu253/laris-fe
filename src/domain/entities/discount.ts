import { z } from 'zod'
import { idSchema } from './common'

export const discountKindSchema = z.enum(['percent', 'amount'])
export type DiscountKind = z.infer<typeof discountKindSchema>
/** order = potongan dari seluruh pesanan; item = potongan untuk satu baris. */
export const discountScopeSchema = z.enum(['order', 'item'])
export type DiscountScope = z.infer<typeof discountScopeSchema>

/** Diskon master dari dashboard. Sesuai GET /discounts dan /sync/pull. */
export const discountSchema = z.object({
  id: idSchema,
  name: z.string(),
  kind: discountKindSchema,
  value: z.number().int(),
  scope: discountScopeSchema,
  maxAmount: z.number().int().nullable().default(null),
  /** Hanya bisa dipakai bila pesanan punya member. */
  membersOnly: z.boolean().default(false),
  active: z.boolean().default(true),
  sort: z.number().int().default(0),
  deleted: z.boolean().default(false),
})
export type Discount = z.infer<typeof discountSchema>

export const discountInputSchema = z
  .object({
    name: z.string().trim().min(1, 'Nama diskon wajib diisi').max(40, 'Maksimal 40 huruf'),
    kind: discountKindSchema,
    value: z.number().int().min(1, 'Nilai diskon wajib diisi'),
    scope: discountScopeSchema,
    maxAmount: z.number().int().min(1, 'Batas harus lebih dari 0').nullable(),
    membersOnly: z.boolean(),
    active: z.boolean(),
  })
  .refine((d) => d.kind !== 'percent' || d.value <= 100, { path: ['value'], message: 'Diskon persen maksimal 100' })
export type DiscountInput = z.infer<typeof discountInputSchema>

/**
 * Diskon yang dipasang kasir di keranjang. Potongan rupiah dihitung ulang dari dasar
 * setiap kali keranjang berubah (persen ikut naik turun dengan qty).
 * discountId null = diskon manual yang diketik kasir.
 */
export const appliedDiscountSchema = z.object({
  discountId: idSchema.nullable(),
  name: z.string().trim().min(1, 'Nama diskon wajib diisi').max(40, 'Maksimal 40 huruf'),
  kind: discountKindSchema,
  value: z.number().int().min(1, 'Nilai diskon wajib diisi'),
  maxAmount: z.number().int().nullable().default(null),
})
export type AppliedDiscount = z.infer<typeof appliedDiscountSchema>

/**
 * Potongan rupiah dari dasar `base`. Identik dengan backend (lairs-be src/modules/discounts/domain/discount.ts):
 * persen dibulatkan Math.round, dibatasi maxAmount, tidak pernah melebihi base.
 */
export function discountAmount(d: Pick<AppliedDiscount, 'kind' | 'value'> & { maxAmount?: number | null }, base: number): number {
  if (base <= 0) return 0
  const raw = d.kind === 'percent' ? Math.round((base * d.value) / 100) : d.value
  const capped = d.maxAmount != null ? Math.min(raw, d.maxAmount) : raw
  return Math.max(0, Math.min(base, capped))
}

export const fromMaster = (d: Discount): AppliedDiscount => ({ discountId: d.id, name: d.name, kind: d.kind, value: d.value, maxAmount: d.maxAmount })

/** Diskon aktif untuk satu cakupan, urut sesuai dashboard. Diskon khusus member hanya bila pesanan punya member. */
export const pickableDiscounts = (list: Discount[], scope: DiscountScope, hasMember = false): Discount[] =>
  list
    .filter((d) => d.active && !d.deleted && d.scope === scope && (hasMember || !d.membersOnly))
    .sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name))

/** Id diskon master yang khusus member; dipakai untuk melepas diskon itu saat member dilepas. */
export const memberOnlyIds = (list: Discount[]): Set<string> => new Set(list.filter((d) => d.membersOnly).map((d) => d.id))

/** Label singkat: "10%" atau "Rp5.000". */
export const discountValueLabel = (d: Pick<AppliedDiscount, 'kind' | 'value'>, rupiah: (n: number) => string): string =>
  d.kind === 'percent' ? `${d.value}%` : rupiah(d.value)
