import { clearWorkingData, currentWorkspace, pendingOutboxCount, setCurrentWorkspace, workspaceId } from '@/data/db/workspace'
import { AppError } from '@/core/lib/result'
import type { AppMode } from '@/di/container'
import { useCartStore } from './cart-store'
import { useCashierStore } from './cashier-store'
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
    useTaxStore.setState({ rules: [], seeded: false })
    useAttendanceStore.setState({ records: [] })
    useCashRecapStore.setState({ entries: [] })
    useCashierStore.getState().signOut()
  }
  if (!opts.keepDevice) useSessionStore.getState().forgetDevice()
  useSyncStore.setState({ pending: 0, failed: 0, oldestPendingAt: null, lastSyncAt: null, lastError: null })
}
