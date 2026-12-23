import { z } from 'zod'
import { channelSchema, type Channel, type PaymentMethod } from './order'

/** Metode bayar dan kanal ojol yang tampil di kasir. Tunai selalu aktif. Sesuai GET/PUT /settings/payment. */
export const paymentSettingsSchema = z.object({
  qrisOn: z.boolean().default(true),
  qrisLabel: z.string().max(60, 'Maksimal 60 huruf').default(''),
  edcOn: z.boolean().default(true),
  edcBanks: z.array(z.string().trim().min(1, 'Nama bank wajib diisi').max(30, 'Maksimal 30 huruf')).max(10, 'Maksimal 10 bank').default([]),
  ojolOn: z.boolean().default(true),
  channels: z
    .object({ gofood: z.boolean(), grabfood: z.boolean(), shopeefood: z.boolean() })
    .default({ gofood: true, grabfood: true, shopeefood: true }),
  /** Open bill (bayar di akhir) tersedia di kasir. Bawaannya mati. */
  openBillOn: z.boolean().default(false),
})
export type PaymentSettings = z.infer<typeof paymentSettingsSchema>

export const defaultPaymentSettings: PaymentSettings = paymentSettingsSchema.parse({})

/** Rapikan sebelum disimpan: spasi, nama kosong, dan bank kembar dibuang (sama dengan server). */
export function normalizePaymentSettings(s: PaymentSettings): PaymentSettings {
  const seen = new Set<string>()
  const edcBanks = s.edcBanks
    .map((b) => b.trim())
    .filter((b) => {
      const k = b.toLowerCase()
      if (!b || seen.has(k)) return false
      seen.add(k)
      return true
    })
  return { ...s, qrisLabel: s.qrisLabel.trim(), edcBanks }
}

/** Metode bayar langsung (bukan ojol) yang tampil di kasir, urut tetap. */
export function directMethods(s: PaymentSettings): PaymentMethod[] {
  return ['cash', ...(s.qrisOn ? (['qris'] as const) : []), ...(s.edcOn ? (['edc'] as const) : [])]
}

/** Kanal ojol yang aktif. Kosong bila ojol dimatikan. */
export function activeChannels(s: PaymentSettings): Channel[] {
  if (!s.ojolOn) return []
  return channelSchema.options.filter((c) => s.channels[c])
}

/** Referensi pembayaran EDC: "<bank> <kode approval>", maks 40 karakter. */
export function edcReference(bank: string | null, code: string): string | null {
  const ref = [bank, code.trim()].filter(Boolean).join(' ').slice(0, 40)
  return ref || null
}
