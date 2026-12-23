import { container } from '@/di/container'
import type { PullResult } from '@/domain/entities/sync'
import { useAttendanceStore } from './attendance-store'
import { useBillsStore } from './bills-store'
import { useSavedOrdersStore } from './saved-orders-store'
import { applyServerTaxRules } from './tax-sync'
import { uploadLocalData } from './upload-local'

/** Terapkan bagian hasil tarik yang tidak masuk katalog. Field yang tidak dikirim server dibiarkan. */
export async function applyPulledExtras(result: PullResult, since: string | null): Promise<void> {
  if (!useSavedOrdersStore.persist.hasHydrated()) await useSavedOrdersStore.persist.rehydrate()
  // Server yang mengirim absensi sudah bisa menerima data versi lama di perangkat.
  if (result.attendances) await uploadLocalData(result)
  if (result.taxRules) await applyServerTaxRules(result.taxRules)
  // Server lama (tanpa absensi di tarikan) belum menerima unggahan data lama di atas,
  // jadi pesanan tersimpan di perangkat tidak boleh ditimpa daftar darinya.
  if (!result.attendances) return

  const unsent = await container().outbox.unsent()
  const idsOf = (...types: string[]) => new Set(unsent.filter((e) => types.includes(e.type)).map((e) => e.entityId))
  if (result.savedOrders) {
    useSavedOrdersStore.getState().merge(result.savedOrders, {
      full: since === null,
      unsentSaved: idsOf('saved_order.saved'),
      unsentClosed: idsOf('saved_order.closed'),
    })
  }
  if (result.bills) {
    if (!useBillsStore.persist.hasHydrated()) await useBillsStore.persist.rehydrate()
    const billsUnsent = idsOf('bill.saved', 'bill.cancelled')
    // Bill yang sudah dibayar di sini tetapi order-nya belum sampai di server masih terlihat terbuka di sana.
    for (const e of unsent) {
      const billId = e.type === 'order.paid' ? (e.payload as { order?: { billId?: string } }).order?.billId : undefined
      if (billId) billsUnsent.add(billId)
    }
    useBillsStore.getState().merge(result.bills, { full: since === null, unsent: billsUnsent })
  }
  useAttendanceStore.getState().merge(result.attendances, idsOf('attendance.clock_in', 'attendance.clock_out'))
}
