import { z } from 'zod'
import { idSchema } from './common'

/** Meja dine-in. Nama disalin ke order.table saat kasir memilih meja. */
export const diningTableSchema = z.object({
  id: idSchema,
  name: z.string(),
  area: z.string().nullable().default(null),
  sort: z.number().int().default(0),
  active: z.boolean().default(true),
  deleted: z.boolean().default(false),
})
export type DiningTable = z.infer<typeof diningTableSchema>

/** Input form meja. Sesuai body POST/PATCH /tables. */
export const tableInputSchema = z.object({
  name: z.string().trim().min(1, 'Nama meja wajib diisi').max(20, 'Maksimal 20 huruf'),
  area: z
    .string()
    .trim()
    .max(30, 'Maksimal 30 huruf')
    .transform((a) => a || null)
    .nullable(),
  active: z.boolean(),
})
export type TableInput = z.infer<typeof tableInputSchema>

/** Meja yang bisa dipilih kasir, urut sesuai pengaturan. */
export const pickableTables = (tables: DiningTable[]) =>
  tables.filter((t) => t.active && !t.deleted).sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name, 'id', { numeric: true }))
