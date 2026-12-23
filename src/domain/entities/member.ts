import { z } from 'zod'
import { idSchema } from './common'

/**
 * Member pelanggan. Opsional: transaksi tetap bisa tanpa member.
 * Statistik (poin, kunjungan, total belanja) dihitung server dari transaksi yang tidak dibatalkan.
 * Sesuai GET /members dan /sync/pull.
 */
export const memberSchema = z.object({
  id: idSchema,
  name: z.string(),
  phone: z.string(),
  email: z.string().nullable().default(null),
  birthDate: z.string().nullable().default(null),
  note: z.string().nullable().default(null),
  points: z.number().int().default(0),
  visitCount: z.number().int().default(0),
  totalSpent: z.number().int().default(0),
  lastVisitAt: z.string().nullable().default(null),
  joinedAt: z.string(),
  deleted: z.boolean().default(false),
})
export type Member = z.infer<typeof memberSchema>

/**
 * Cara mendapat poin: per nominal belanja, atau 1 poin per item (dihitung per jumlah). Subtotal = setelah diskon dan tukar poin, sebelum service dan pajak.
 * pointsOn false = poin dibekukan: tidak bertambah dan tidak bisa ditukar, saldo tetap tersimpan.
 */
export const memberSettingsSchema = z.object({
  pointsOn: z.boolean(),
  /** Server lama tidak mengirimnya. */
  earnMode: z.enum(['amount', 'item']).default('amount'),
  /** earnMode amount: tiap belanja `pointsPerAmount` rupiah mendapat `earnPoints` poin. */
  pointsPerAmount: z.number().int().min(100, 'Nominal belanja minimal Rp100'),
  earnPoints: z.number().int().min(1, 'Jumlah poin minimal 1').max(1000, 'Jumlah poin maksimal 1.000').default(1),
  /** Poin boleh ditukar jadi potongan di kasir (hanya berlaku saat pointsOn). Server lama tidak mengirimnya. */
  redeemOn: z.boolean().default(false),
  /** Rupiah potongan untuk 1 poin yang ditukar. */
  pointValue: z.number().int().min(1, 'Nilai 1 poin minimal Rp1').max(1_000_000, 'Nilai 1 poin maksimal Rp1.000.000').default(1),
})
export type MemberSettings = z.infer<typeof memberSettingsSchema>
/** Bawaan: belanja Rp100 = 1 poin, 1 poin = Rp1 saat ditukar (setara 1%). Sama dengan backend. */
export const defaultMemberSettings: MemberSettings = { pointsOn: true, earnMode: 'amount', pointsPerAmount: 100, earnPoints: 1, redeemOn: false, pointValue: 1 }

/** Poin satu transaksi. Sama persis dengan lairs-be src/modules/members/domain/member.ts. */
export function pointsFor(subtotal: number, itemCount: number, s: MemberSettings): number {
  if (!s.pointsOn || subtotal <= 0) return 0
  if (s.earnMode === 'item') return itemCount
  return s.pointsPerAmount > 0 ? Math.floor(subtotal / s.pointsPerAmount) * s.earnPoints : 0
}

/** Poin terbanyak yang bisa ditukar: dibatasi saldo dan `base` (jumlah setelah diskon). Hanya kelipatan utuh, jadi poin tidak terbuang. */
export function maxRedeemable(balance: number, base: number, s: MemberSettings): number {
  if (!s.pointsOn || !s.redeemOn || s.pointValue < 1) return 0
  return Math.max(0, Math.min(balance, Math.floor(base / s.pointValue)))
}

/** No HP: angka saja, +62/62 jadi 0, awalan 8 jadi 08. Null bila bukan 9-15 digit. Sama dengan backend. */
export function normalizePhone(raw: string): string | null {
  let d = raw.replace(/\D/g, '')
  if (d.startsWith('62')) d = `0${d.slice(2)}`
  else if (d.startsWith('8')) d = `0${d}`
  return d.length >= 9 && d.length <= 15 ? d : null
}

/** 081234567890 → 0812-3456-7890 */
export function formatPhone(p: string): string {
  return p.replace(/^(\d{4})(\d{4})(\d+)$/, '$1-$2-$3')
}

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Maksimal ${max} karakter`)
    .transform((v) => v || null)
    .nullable()

export const memberInputSchema = z.object({
  name: z.string().trim().min(1, 'Nama wajib diisi').max(60, 'Maksimal 60 karakter'),
  phone: z
    .string()
    .trim()
    .min(1, 'No HP wajib diisi')
    .transform((v, ctx) => {
      const p = normalizePhone(v)
      if (!p) {
        ctx.addIssue({ code: 'custom', message: 'No HP tidak valid' })
        return z.NEVER
      }
      return p
    }),
  email: optionalText(120).refine((v) => !v || /^\S+@\S+\.\S+$/.test(v), 'Email tidak valid'),
  birthDate: z
    .string()
    .trim()
    .transform((v) => v || null)
    .nullable()
    .refine((v) => !v || /^\d{4}-\d{2}-\d{2}$/.test(v), 'Tanggal tidak valid'),
  note: optionalText(200),
})
export type MemberInput = z.output<typeof memberInputSchema>
export type MemberForm = z.input<typeof memberInputSchema>

/** Member yang dipasang di keranjang/order. Nama dan no HP disalin. */
export interface OrderMember {
  id: string
  name: string
  phone: string
}
export const toOrderMember = (m: Pick<Member, 'id' | 'name' | 'phone'>): OrderMember => ({ id: m.id, name: m.name, phone: m.phone })

/** Cari nama atau no HP (minimal 3 angka). Urut nama. */
export function searchMembers(list: Member[], q: string, limit = 30): Member[] {
  const needle = q.trim().toLowerCase()
  const digits = needle.replace(/\D/g, '')
  const phoneNeedle = digits.startsWith('62') ? `0${digits.slice(2)}` : digits
  const alive = list.filter((m) => !m.deleted)
  const hits = needle
    ? alive.filter((m) => m.name.toLowerCase().includes(needle) || (phoneNeedle.length >= 3 && m.phone.includes(phoneNeedle)))
    : alive
  return hits.sort((a, b) => a.name.localeCompare(b.name)).slice(0, limit)
}

/** Transaksi member untuk riwayat di dashboard. Sesuai GET /members/:id. */
export const memberOrderSchema = z.object({
  id: z.string(),
  number: z.string(),
  paidAt: z.string(),
  total: z.number(),
  pointsEarned: z.number(),
  pointsRedeemed: z.number().default(0),
  itemCount: z.number(),
  voided: z.boolean(),
  refunded: z.number(),
})
export type MemberOrder = z.infer<typeof memberOrderSchema>
export interface MemberDetail {
  member: Member
  orders: MemberOrder[]
}
