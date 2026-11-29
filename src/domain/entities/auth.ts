import { z } from 'zod'
import { idSchema } from './common'

export const tenantSchema = z.object({ id: idSchema, name: z.string() })
export const ownerSchema = z.object({ id: idSchema, name: z.string(), email: z.string() })

export const authSessionSchema = z.object({
  accessToken: z.string(),
  refreshToken: z.string(),
  tenant: tenantSchema,
  owner: ownerSchema,
})

export type Tenant = z.infer<typeof tenantSchema>
export type Owner = z.infer<typeof ownerSchema>
export type AuthSession = z.infer<typeof authSessionSchema>

/** Validasi form login pemilik. */
export const loginInputSchema = z.object({
  email: z.email('Format email belum benar'),
  password: z.string().min(8, 'Kata sandi minimal 8 karakter'),
})
export type LoginInput = z.infer<typeof loginInputSchema>

export const registerInputSchema = z.object({
  cafeName: z.string().trim().min(2, 'Nama kafe minimal 2 huruf').max(60),
  ownerName: z.string().trim().min(2, 'Nama minimal 2 huruf').max(60),
  email: z.email('Format email belum benar'),
  password: z.string().min(8, 'Kata sandi minimal 8 karakter'),
})
export type RegisterInput = z.infer<typeof registerInputSchema>
