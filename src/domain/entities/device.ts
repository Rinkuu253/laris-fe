import { z } from 'zod'
import { idSchema } from './common'

export const deviceSchema = z.object({
  id: idSchema,
  name: z.string(),
  code: z.string(),
  /** Hanya dari GET /devices; undefined di respons daftar perangkat. */
  lastSyncAt: z.string().nullable().optional(),
  createdAt: z.string().optional(),
})
export type Device = z.infer<typeof deviceSchema>

export const registerDeviceInputSchema = z.object({
  name: z.string().trim().min(2, 'Nama perangkat minimal 2 huruf').max(40),
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{2,6}$/, 'Kode 2 sampai 6 huruf atau angka, mis. KSR1'),
})
export type RegisterDeviceInput = z.infer<typeof registerDeviceInputSchema>

export const deviceRegistrationSchema = z.object({ device: deviceSchema, deviceToken: z.string() })
export type DeviceRegistration = z.infer<typeof deviceRegistrationSchema>
