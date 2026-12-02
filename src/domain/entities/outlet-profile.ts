import { z } from 'zod'

/** Identitas outlet. Struk membaca nama, alamat, kontak, NPWP, dan logo dari sini. Sesuai GET/PUT /settings/outlet. */
export const outletProfileSchema = z.object({
  name: z.string().trim().min(1, 'Nama outlet wajib diisi').max(32, 'Maksimal 32 huruf'),
  address: z.string().max(96, 'Maksimal 96 huruf').default(''),
  phone: z.string().max(30, 'Maksimal 30 huruf').default(''),
  social: z.string().max(64, 'Maksimal 64 huruf').default(''),
  email: z.union([z.literal(''), z.string().trim().email('Format email tidak valid').max(100)]).default(''),
  npwp: z.string().max(32, 'Maksimal 32 huruf').default(''),
  logoUrl: z.string().nullable().default(null),
})
export type OutletProfile = z.infer<typeof outletProfileSchema>

export const defaultOutletProfile = (name = 'Kafe Saya'): OutletProfile => outletProfileSchema.parse({ name })

/** Rapikan sebelum disimpan (sama dengan server). */
export const normalizeOutletProfile = (p: OutletProfile): OutletProfile => ({
  name: p.name.trim(),
  address: p.address.trim(),
  phone: p.phone.trim(),
  social: p.social.trim(),
  email: p.email.trim().toLowerCase(),
  npwp: p.npwp.trim(),
  logoUrl: p.logoUrl,
})

/** Baris kontak di struk: "0812-xxx · IG @kafe". */
export const contactLine = (p: Pick<OutletProfile, 'phone' | 'social'>): string => [p.phone.trim(), p.social.trim()].filter(Boolean).join(' · ')
