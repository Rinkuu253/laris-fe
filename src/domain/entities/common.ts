import { z } from 'zod'

export const idSchema = z.string().min(1)
export const rupiahSchema = z.number().int()
export const nonNegativeRupiah = rupiahSchema.min(0, 'Harga tidak boleh negatif')
export const isoDateTimeSchema = z.string().min(10)
