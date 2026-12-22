import { db } from '../db/database'
import type { Shift } from '@/domain/entities/shift'
import type { OutboxEntry } from '@/domain/entities/sync'
import type { ShiftRepository } from '@/domain/repositories'

export class ShiftLocalRepository implements ShiftRepository {
  async current(deviceId: string) {
    const open = await db.shifts.where('deviceId').equals(deviceId).filter((s) => s.closedAt === null).toArray()
    return open.sort((a, b) => b.openedAt.localeCompare(a.openedAt))[0] ?? null
  }
  async all() {
    return db.shifts.orderBy('openedAt').reverse().toArray()
  }
  async open(shift: Shift, outbox: OutboxEntry) {
    await db.transaction('rw', db.shifts, db.outbox, async () => {
      await db.shifts.add(shift)
      await db.outbox.add(outbox)
    })
  }
  async updateOpeningCash(shiftId: string, openingCash: number) {
    await db.shifts.where('id').equals(shiftId).modify({ openingCash })
  }
  async commitOpeningCash(shiftId: string, build: (shift: Shift) => OutboxEntry) {
    await db.transaction('rw', db.shifts, db.outbox, async () => {
      const shift = await db.shifts.get(shiftId)
      if (!shift || shift.closedAt !== null || shift.openingCash === shift.openingCashSynced) return
      await db.outbox.add(build(shift))
      await db.shifts.put({ ...shift, openingCashSynced: shift.openingCash })
    })
  }
  async close(shift: Shift, outbox: OutboxEntry) {
    await db.transaction('rw', db.shifts, db.outbox, async () => {
      await db.shifts.put(shift)
      await db.outbox.add(outbox)
    })
  }
}
