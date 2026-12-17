import { isAppError } from '@/core/lib/result'
import { employeeSessionSchema, type EmployeeSession } from '../entities/employee-session'
import type { EmployeeSessionGateway } from '../repositories'

export type ClaimResult =
  | { kind: 'ok'; session: EmployeeSession }
  /** Karyawan masih aktif di perangkat lain: tanya dulu sebelum mengambil alih. */
  | { kind: 'conflict'; other: EmployeeSession }
  /** Server tidak terjangkau: offline first, karyawan tetap boleh masuk; klaim dikirim nanti. */
  | { kind: 'offline' }
  /** Ditolak server (karyawan nonaktif, perangkat dicabut, dll.). */
  | { kind: 'denied'; message: string }

/** Error yang berarti "server tidak bisa dihubungi", bukan penolakan. */
const isUnreachable = (e: unknown) => !isAppError(e) || e.code === 'NETWORK' || (e.status ?? 0) >= 500

/**
 * Klaim sesi karyawan setelah PIN benar. Lihat kontrak API bagian "Dua lapis sesi".
 */
export async function claimEmployeeSession(
  gw: EmployeeSessionGateway,
  input: { employeeId: string; startedAt?: string; force?: boolean },
): Promise<ClaimResult> {
  try {
    return { kind: 'ok', session: await gw.start(input) }
  } catch (e) {
    if (isUnreachable(e)) return { kind: 'offline' }
    if (isAppError(e) && e.code === 'EMPLOYEE_SESSION_ACTIVE') {
      const other = employeeSessionSchema.safeParse((e.details as { session?: unknown } | undefined)?.session)
      if (other.success) return { kind: 'conflict', other: other.data }
    }
    return { kind: 'denied', message: isAppError(e) ? e.message : 'Gagal memulai sesi karyawan' }
  }
}

export type ReconcileResult = Exclude<ClaimResult, { kind: 'conflict' }> | { kind: 'lost'; other: EmployeeSession }

/**
 * Login yang terjadi saat offline diklaim begitu online lagi. Login terakhir menang:
 * bila karyawan ini masuk di perangkat lain SETELAH login offline di sini, perangkat ini kalah;
 * bila sebelumnya, sesi di perangkat lain diambil alih.
 */
export async function reconcileOfflineClaim(
  gw: EmployeeSessionGateway,
  input: { employeeId: string; startedAt: string },
): Promise<ReconcileResult> {
  const first = await claimEmployeeSession(gw, input)
  if (first.kind !== 'conflict') return first
  if (Date.parse(first.other.startedAt) > Date.parse(input.startedAt)) return { kind: 'lost', other: first.other }
  const forced = await claimEmployeeSession(gw, { ...input, force: true })
  return forced.kind === 'conflict' ? { kind: 'lost', other: forced.other } : forced
}
