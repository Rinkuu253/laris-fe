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

/** Form PIN pemilik saat onboarding: nama, PIN 4 digit, dan ulangi PIN. */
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
