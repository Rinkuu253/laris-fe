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
