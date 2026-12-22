import { container } from '@/di/container'
import { db } from '@/data/db/database'
import type { PullResult } from '@/domain/entities/sync'
import { newOutboxEntry } from '@/domain/usecases/outbox'
import { commitOpeningCash } from '@/domain/usecases/shift'
import { toClockInPayload, toClockOutPayload, useAttendanceStore } from './attendance-store'
import { toCashPayload, useCashRecapStore } from './cash-recap-store'
import { toSavedPayload, useSavedOrdersStore } from './saved-orders-store'
import { useSessionStore } from './session-store'

const FLAG = 'localDataUploaded'

/**
 * Sekali per perangkat: kirim data yang dulu hanya tersimpan di sini (absensi, kas, pesanan tersimpan,
 * modal awal shift berjalan). Modal awal shift yang sudah ditutup tidak bisa diubah lagi di server.
 */
export async function uploadLocalData(result: PullResult): Promise<void> {
  const device = useSessionStore.getState().device
  if (!device || (await db.kv.get(FLAG))) return
  const c = container()
  const employees = new Set(result.employees.map((e) => e.id))

  const shift = await c.shifts.current(device.id)
  if (shift) await commitOpeningCash(c.shifts, shift.id)

  const shiftIds = new Set((await c.shifts.all()).filter((s) => s.deviceId === device.id).map((s) => s.id))
  await db.transaction('rw', db.outbox, db.kv, async () => {
    const add = (...args: Parameters<typeof newOutboxEntry>) => db.outbox.add(newOutboxEntry(...args))
    const records = [...useAttendanceStore.getState().records].reverse()
    for (const r of records) {
      if (!r.clockInAt || !employees.has(r.employeeId)) continue
      await add('attendance.clock_in', r.id, toClockInPayload(r))
      if (r.clockOutAt) await add('attendance.clock_out', r.id, toClockOutPayload(r))
    }
    for (const e of [...useCashRecapStore.getState().entries].reverse()) {
      if (shiftIds.has(e.shiftId)) await add('cash.recorded', e.id, toCashPayload(e))
    }
    for (const o of [...useSavedOrdersStore.getState().orders].reverse()) {
      if (o.lines.length) await add('saved_order.saved', o.id, toSavedPayload(o))
    }
    await db.kv.put({ key: FLAG, value: true })
  })
}
