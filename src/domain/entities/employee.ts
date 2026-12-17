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

/** Panjang PIN karyawan (keputusan Mat 2026-12-17: 6 digit, 4 terlalu mudah). */
export const PIN_LENGTH = 6

/** PIN lemah: semua angka sama, atau berurutan naik/turun (123456, 987654). */
export function isWeakPin(pin: string): boolean {
  if (/^(\d)\1+$/.test(pin)) return true
  const d = [...pin].map(Number)
  const step = d[1]! - d[0]!
  return Math.abs(step) === 1 && d.every((x, i) => i === 0 || x - d[i - 1]! === step)
}
export const pinSchema = z
  .string()
  .regex(/^\d{6}$/, 'PIN harus 6 digit angka')
  .refine((p) => !isWeakPin(p), 'PIN terlalu mudah ditebak')

/** Form PIN pemilik saat onboarding: nama, PIN 6 digit, dan ulangi PIN. */
export const ownerSetupSchema = z
  .object({
    name: z.string().trim().min(2, 'Nama minimal 2 huruf').max(30),
    pin: pinSchema,
    pinConfirm: z.string(),
  })
  .refine((v) => v.pin === v.pinConfirm, { path: ['pinConfirm'], message: 'PIN tidak sama' })
export type OwnerSetupInput = { name: string; pin: string }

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

const supervisorAllowed = new Set([
  '/admin',
  '/admin/rekap',
  '/admin/laporan/kategori',
  '/admin/laporan/produk',
  '/admin/laporan/pajak',
  '/admin/laporan/pegawai',
  '/admin/laporan/absensi',
  '/admin/transaksi',
  '/admin/menu',
  '/admin/addon',
  '/admin/diskon',
  '/admin/pajak',
  '/admin/member',
  '/admin/meja',
  '/admin/struk',
])
const kasirAllowed = new Set(['/admin/rekap', '/admin/member', '/admin/struk'])

/**
 * Hak akses halaman area kelola (/admin/*) sesuai peran:
 * - pemilik: semua menu
 * - supervisor: semua kecuali metode bayar, karyawan & PIN, perangkat kasir, profil outlet (struk hanya ganti printer)
 * - kasir: hanya rekap kas, member, dan struk & printer (hanya ganti printer)
 */
export function canAccessAdminRoute(role: string | undefined, pathname: string): boolean {
  const clean = pathname.replace(/\/$/, '') || '/admin'
  if (role === 'pemilik') return true
  if (role === 'supervisor') return supervisorAllowed.has(clean)
  if (role === 'kasir') return kasirAllowed.has(clean)
  return false
}

/** Hanya pemilik yang boleh mengubah isi/teks/pajak/service struk; supervisor & kasir hanya ganti device printer. */
export const canEditReceiptSettings = (role: string | undefined) => role === 'pemilik'
