import { z } from 'zod'
import { idSchema } from './common'

/** onboardedAt: null = akun baru yang belum menyelesaikan onboarding pemilik. Mode demo tidak mengirimnya (= selesai). */
export const tenantSchema = z.object({ id: idSchema, name: z.string(), onboardedAt: z.string().nullable().optional() })
/** isPlatformAdmin: akun ini boleh mengundang akun kafe baru (env PLATFORM_ADMIN_EMAILS di backend). */
export const ownerSchema = z.object({ id: idSchema, name: z.string(), email: z.string(), isPlatformAdmin: z.boolean().optional() })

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

/** Tenant perlu onboarding pemilik (hanya bila server menyatakan belum selesai). */
export const needsOnboarding = (a: AuthSession | null | undefined) => !!a && a.tenant.onboardedAt === null

/** Langkah onboarding yang sudah dikerjakan. Sesuai GET /onboarding. */
export const onboardingProgressSchema = z.object({
  ownerPin: z.boolean(),
  outletProfile: z.boolean(),
  device: z.boolean(),
  menu: z.boolean(),
  employees: z.boolean(),
})
export type OnboardingProgress = z.infer<typeof onboardingProgressSchema>

export const onboardingStatusSchema = z.object({
  onboardedAt: z.string().nullable(),
  ownerEmployee: z.object({ id: idSchema, name: z.string() }).nullable(),
  progress: onboardingProgressSchema,
})
export type OnboardingStatus = z.infer<typeof onboardingStatusSchema>

/** Form terima undangan: email berasal dari undangan, tidak bisa diubah. */
export const acceptInviteInputSchema = z.object({
  cafeName: z.string().trim().min(2, 'Nama kafe minimal 2 huruf').max(60),
  ownerName: z.string().trim().min(2, 'Nama minimal 2 huruf').max(60),
  password: z.string().min(8, 'Kata sandi minimal 8 karakter'),
})
export type AcceptInviteInput = z.infer<typeof acceptInviteInputSchema>
