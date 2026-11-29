import type { z } from 'zod'
import { AppError } from '@/core/lib/result'

/** Validasi respons server dengan Zod supaya data rusak tidak masuk ke IndexedDB. */
export function parseResponse<S extends z.ZodType>(schema: S, data: unknown, what: string): z.infer<S> {
  const r = schema.safeParse(data)
  if (!r.success) throw new AppError('BAD_RESPONSE', `Respons server untuk ${what} tidak sesuai kontrak.`, { details: r.error.issues })
  return r.data
}
