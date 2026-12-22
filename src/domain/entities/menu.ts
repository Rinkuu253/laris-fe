import { z } from 'zod'
import { idSchema, nonNegativeRupiah } from './common'

export const addonSchema = z.object({ id: idSchema, name: z.string(), price: nonNegativeRupiah })
export type Addon = z.infer<typeof addonSchema>

/** Add-on bersama: satu master, dipasang ke banyak menu lewat MenuItem.addonIds. Sesuai GET /addons. */
export const sharedAddonSchema = z.object({
  id: idSchema,
  name: z.string(),
  price: nonNegativeRupiah,
  available: z.boolean().default(true),
  sort: z.number().int().default(0),
  deleted: z.boolean().default(false),
})
export type SharedAddon = z.infer<typeof sharedAddonSchema>

export const sharedAddonInputSchema = z.object({
  name: z.string().trim().min(1, 'Nama add-on wajib diisi').max(30, 'Maksimal 30 huruf'),
  price: nonNegativeRupiah,
  available: z.boolean(),
})
export type SharedAddonInput = z.infer<typeof sharedAddonInputSchema>

export const addonGroupOptionSchema = z.object({
  id: idSchema,
  name: z.string(),
  price: nonNegativeRupiah,
  available: z.boolean().default(true),
})
export type AddonGroupOption = z.infer<typeof addonGroupOptionSchema>

/**
 * Kategori add-on: pilihan dengan aturan wajib/opsional dan pilih satu/lebih dari satu.
 * Dipasang ke menu lewat MenuItem.addonGroupIds. Sesuai GET /addon-groups.
 */
export const addonGroupSchema = z.object({
  id: idSchema,
  name: z.string(),
  required: z.boolean(),
  multiple: z.boolean(),
  /** Hanya untuk multiple; null = tanpa batas. */
  maxSelect: z.number().int().nullable().default(null),
  options: z.array(addonGroupOptionSchema),
  sort: z.number().int().default(0),
  deleted: z.boolean().default(false),
})
export type AddonGroup = z.infer<typeof addonGroupSchema>

export const addonGroupInputSchema = z
  .object({
    name: z.string().trim().min(1, 'Nama kategori wajib diisi').max(30, 'Maksimal 30 huruf'),
    required: z.boolean(),
    multiple: z.boolean(),
    maxSelect: z.number().int().min(2, 'Batas minimal 2 pilihan').max(50, 'Batas maksimal 50 pilihan').nullable(),
    options: z
      .array(
        z.object({
          id: z.string().optional(),
          name: z.string().trim().min(1, 'Nama pilihan wajib diisi').max(30, 'Maksimal 30 huruf'),
          price: nonNegativeRupiah,
          available: z.boolean(),
        }),
      )
      .min(1, 'Isi minimal satu pilihan')
      .max(50, 'Maksimal 50 pilihan'),
  })
export type AddonGroupInput = z.infer<typeof addonGroupInputSchema>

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
  /** Add-on khusus menu ini. */
  addons: z.array(addonSchema).default([]),
  /** Add-on bersama yang tampil untuk menu ini. */
  addonIds: z.array(idSchema).default([]),
  /** Kategori add-on yang tampil untuk menu ini. */
  addonGroupIds: z.array(idSchema).default([]),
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
  addonIds: z.array(z.string()),
  addonGroupIds: z.array(z.string()),
})
export type MenuItemInput = z.infer<typeof menuItemInputSchema>

/**
 * Add-on yang ditawarkan kasir untuk satu menu: add-on bersama yang dipasang (urut sesuai master,
 * hanya yang tersedia) lalu add-on khusus menu itu.
 */
export function addonsForItem(item: Pick<MenuItem, 'addons' | 'addonIds'> | undefined, shared: SharedAddon[]): Addon[] {
  if (!item) return []
  const ids = new Set(item.addonIds ?? [])
  const fromShared = shared
    .filter((a) => ids.has(a.id) && a.available && !a.deleted)
    .sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name))
    .map((a) => ({ id: a.id, name: a.name, price: a.price }))
  return [...fromShared, ...item.addons]
}
