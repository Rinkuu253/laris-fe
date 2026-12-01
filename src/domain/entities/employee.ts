import { z } from 'zod'
import { idSchema } from './common'

export const roleSchema = z.enum(['kasir', 'supervisor', 'pemilik'])
export type Role = z.infer<typeof roleSchema>

export const roleLabel: Record<Role, string> = { kasir: 'Kasir', supervisor: 'Supervisor', pemilik: 'Pemilik' }

export const employeeSchema = z.object({
  id: idSchema,
  name: z.string(),
  role: roleSchema,
  pinHash: z.string(),
  pinSalt: z.string(),
  active: z.boolean(),
})
export type Employee = z.infer<typeof employeeSchema>

const weakPins = new Set(['0000', '1234', '1111', '4321'])
export const pinSchema = z
  .string()
  .regex(/^\d{4}$/, 'PIN harus 4 digit angka')
  .refine((p) => !weakPins.has(p), 'PIN terlalu mudah ditebak')

export const employeeInputSchema = z.object({
  name: z.string().trim().min(2, 'Nama minimal 2 huruf').max(30),
  role: roleSchema.exclude(['pemilik']),
  pin: pinSchema,
})
export type EmployeeInput = z.infer<typeof employeeInputSchema>

/** Ubah nama dan peran (tanpa PIN). Peran pemilik dipertahankan apa adanya. */
export const employeeProfileSchema = z.object({
  name: employeeInputSchema.shape.name,
  role: roleSchema,
})

/** Peran yang boleh membuka dashboard dan pengaturan (/admin). */
export const canManage = (role: string | undefined) => role === 'pemilik' || role === 'supervisor'
