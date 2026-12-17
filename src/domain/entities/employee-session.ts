import { z } from 'zod'

const deviceRefSchema = z.object({ id: z.string(), name: z.string(), code: z.string() })

export const employeeSessionEndReasonSchema = z.enum([
  'logout',
  'taken_over',
  'ended_by_owner',
  'device_revoked',
  'employee_disabled',
  'expired',
])
export type EmployeeSessionEndReason = z.infer<typeof employeeSessionEndReasonSchema>

/** Sesi karyawan di server: karyawan yang sedang bertugas di satu perangkat (lapis kedua di bawah sesi akun). */
export const employeeSessionSchema = z.object({
  id: z.string(),
  employeeId: z.string(),
  employeeName: z.string(),
  device: deviceRefSchema,
  startedAt: z.string(),
  lastSeenAt: z.string(),
  active: z.boolean(),
  endedAt: z.string().nullable(),
  endReason: employeeSessionEndReasonSchema.nullable(),
  endedBy: deviceRefSchema.nullable(),
})
export type EmployeeSession = z.infer<typeof employeeSessionSchema>

/** Konfigurasi publik dari GET /config. */
export const publicConfigSchema = z.object({
  allowRegister: z.boolean(),
  limits: z.object({ devices: z.number(), employees: z.number(), employeeSessionStaleMinutes: z.number() }),
})
export type PublicConfig = z.infer<typeof publicConfigSchema>

/** Batas per akun (keputusan Mat 2026-12-17); sama dengan backend. */
export const MAX_ACTIVE_DEVICES = 5
export const MAX_ACTIVE_EMPLOYEES = 5

/** Pesan untuk layar PIN saat sesi karyawan di perangkat ini diakhiri dari tempat lain. */
export function endedMessage(s: Pick<EmployeeSession, 'employeeName' | 'endReason' | 'endedBy'>): string {
  const who = s.employeeName
  switch (s.endReason) {
    case 'taken_over':
      return `${who} masuk di perangkat ${s.endedBy ? `${s.endedBy.name} (${s.endedBy.code})` : 'lain'}, jadi keluar dari perangkat ini.`
    case 'ended_by_owner':
      return `${who} dikeluarkan dari perangkat ini oleh pemilik.`
    case 'employee_disabled':
      return `${who} sudah dinonaktifkan.`
    case 'device_revoked':
      return 'Perangkat ini sudah dicabut dari akun kafe.'
    case 'expired':
      return `Sesi ${who} sudah kedaluwarsa. Masukkan PIN lagi.`
    default:
      return `${who} sudah keluar dari perangkat ini.`
  }
}
