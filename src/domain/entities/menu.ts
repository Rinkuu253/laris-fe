import { z } from 'zod'
import { idSchema, nonNegativeRupiah } from './common'

export const addonSchema = z.object({ id: idSchema, name: z.string(), price: nonNegativeRupiah })
export type Addon = z.infer<typeof addonSchema>

export const categorySchema = z.object({
  id: idSchema,
  name: z.string(),
  sort: z.number().int().default(0),
  deleted: z.boolean().default(false),
})
export type Category = z.infer<typeof categorySchema>

export const menuItemSchema = z.object({
  id: idSchema,
  categoryId: idSchema,
  name: z.string(),
  price: nonNegativeRupiah,
  /** Harga khusus pesanan ojol; null = sama dengan price. */
  onlinePrice: nonNegativeRupiah.nullable().default(null),
  available: z.boolean(),
  deleted: z.boolean().default(false),
  addons: z.array(addonSchema).default([]),
})
export type MenuItem = z.infer<typeof menuItemSchema>

/** Input form kategori (dashboard pemilik). */
export const categoryInputSchema = z.object({
  name: z.string().trim().min(1, 'Nama kategori wajib diisi').max(30, 'Maksimal 30 huruf'),
  sort: z.number().int().default(0),
})
export type CategoryInput = z.infer<typeof categoryInputSchema>

/** Input form item menu (dashboard pemilik). Sesuai body POST/PATCH /menu-items. */
export const menuItemInputSchema = z.object({
  categoryId: z.string().min(1, 'Pilih kategori'),
  name: z.string().trim().min(1, 'Nama menu wajib diisi').max(40, 'Maksimal 40 huruf'),
  price: z.number().int().min(1, 'Harga wajib diisi'),
  onlinePrice: z.number().int().min(1, 'Harga ojol harus lebih dari 0').nullable(),
  available: z.boolean(),
  addons: z.array(
    z.object({
      id: z.string().optional(),
      name: z.string().trim().min(1, 'Nama add-on wajib diisi').max(30, 'Maksimal 30 huruf'),
      price: nonNegativeRupiah,
    }),
  ),
})
export type MenuItemInput = z.infer<typeof menuItemInputSchema>
