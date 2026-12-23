import { clearWorkingData, currentWorkspace, pendingOutboxCount, setCurrentWorkspace, workspaceId } from '@/data/db/workspace'
import { AppError } from '@/core/lib/result'
import { container, type AppMode } from '@/di/container'
import { useCartStore } from './cart-store'
import { useCashierStore } from './cashier-store'
import { useBillsStore } from './bills-store'
import { useSavedOrdersStore } from './saved-orders-store'
import { useTaxStore } from './tax-store'
import { useAttendanceStore } from './attendance-store'
import { useCashRecapStore } from './cash-recap-store'
import { useSessionStore } from './session-store'
import { useSyncStore } from './sync-store'

/**
 * Pastikan data kerja di perangkat milik akun kafe yang baru masuk.
 * Bila akunnya berbeda (tenant lain, atau pindah antara mode server dan mode lokal/demo),
 * semua salinan data akun sebelumnya dihapus supaya tidak tampil di akun baru.
 *
 * Dipanggil setelah login/daftar berhasil dan sebelum sesi disimpan.
 */
export async function enterWorkspace(mode: AppMode, tenantId: string) {
  const next = workspaceId(mode, tenantId)
  const prev = currentWorkspace()
  if (prev === next) return
  const pending = await pendingOutboxCount()

  // Versi lama hanya menyimpan id tenant, jadi salinan data master bisa tercampur data demo.
  // Untuk tenant yang sama di mode server: buang salinan master (ditarik ulang), perangkat tetap terdaftar.
  if (prev === `?:${tenantId}` && mode === 'api') {
    await clearWorkingData({ keepTransactions: pending > 0 })
    resetAccountStores({ keepDevice: true, keepTransactions: pending > 0 })
    setCurrentWorkspace(next)
    return
  }
  // Transaksi akun server lain yang belum terkirim tidak boleh hilang diam-diam.
  if (prev?.startsWith('api:') && pending > 0) {
    throw new AppError(
      'PENDING_OTHER_ACCOUNT',
      `Masih ada ${pending} data akun kafe sebelumnya yang belum terkirim. Masuk lagi ke akun itu dan tunggu sinkron selesai.`,
    )
  }
  await clearWorkingData()
  resetAccountStores({ keepDevice: false, keepTransactions: false })
  setCurrentWorkspace(next)
}

/** Kosongkan state di memori (dan persist-nya) yang milik akun sebelumnya. */
function resetAccountStores(opts: { keepDevice: boolean; keepTransactions: boolean }) {
  useCartStore.getState().clear()
  useCashierStore.getState().lock()
  if (!opts.keepTransactions) {
    useSavedOrdersStore.getState().clear()
    useBillsStore.getState().clear()
    useTaxStore.getState().reset()
    useAttendanceStore.setState({ records: [] })
    useCashRecapStore.setState({ entries: [] })
    useCashierStore.getState().signOut()
  }
  if (!opts.keepDevice) useSessionStore.getState().forgetDevice()
  useSyncStore.setState({ pending: 0, failed: 0, oldestPendingAt: null, lastSyncAt: null, lastError: null })
}

/**
 * Samakan status onboarding sesi dengan server. Sesi yang tersimpan sebelum ada onboarding
 * tidak membawa `onboardedAt`, jadi akun lama tanpa PIN pemilik bisa tertahan di layar PIN.
 * Mengembalikan true bila akun masih perlu onboarding. Gagal (offline) = sesi tidak diubah.
 */
export async function refreshOnboardingStatus(): Promise<boolean | null> {
  const s = useSessionStore.getState()
  if (!s.auth) return null
  try {
    const st = await container().auth.onboardingStatus()
    const cur = useSessionStore.getState().auth
    if (cur) useSessionStore.getState().setAuth({ ...cur, tenant: { ...cur.tenant, onboardedAt: st.onboardedAt } })
    return st.onboardedAt === null
  } catch {
    return null
  }
}
