import { db } from '../db/database'
import type { OutboxEntry } from '@/domain/entities/sync'
import type { OutboxRepository } from '@/domain/repositories'

const toPending = (e: OutboxEntry): OutboxEntry => ({ ...e, status: 'pending', attempts: 0, nextAttemptAt: 0 })

export class OutboxLocalRepository implements OutboxRepository {
  async due(now: number, limit: number) {
    const rows = await db.outbox.where('status').equals('pending').toArray()
    // Jeda retry hanya menentukan kapan mencoba lagi. Sekali mencoba, semua yang menunggu ikut dikirim
    // menurut urutan waktu (UUIDv7), supaya entri baru tidak mendahului yang menjadi syaratnya
    // (shift.opened sebelum cash.recorded, clock_in sebelum clock_out).
    if (!rows.some((e) => e.nextAttemptAt <= now)) return []
    return rows.sort((a, b) => a.id.localeCompare(b.id)).slice(0, limit)
  }
  async add(entry: OutboxEntry) {
    await db.outbox.add(entry)
  }
  /** Entri yang belum diterima server (menunggu atau ditolak). */
  async unsent() {
    return db.outbox.where('status').anyOf('pending', 'failed').toArray()
  }
  async pendingCount() {
    return db.outbox.where('status').equals('pending').count()
  }
  async oldestPendingAt() {
    const rows = await db.outbox.where('status').equals('pending').toArray()
    return rows.map((r) => r.createdAt).sort()[0] ?? null
  }
  async update(entries: OutboxEntry[]) {
    await db.outbox.bulkPut(entries)
  }
  async requeueSent(ids: string[]) {
    await db.transaction('rw', db.outbox, db.orders, async () => {
      const rows = (await db.outbox.bulkGet(ids)).filter((e) => e?.status === 'sent') as OutboxEntry[]
      if (rows.length === 0) return
      await db.outbox.bulkPut(rows.map(toPending))
      const orderIds = rows.filter((e) => e.type === 'order.paid').map((e) => e.entityId)
      await db.orders.where('id').anyOf(orderIds).modify({ syncStatus: 'local' })
    })
  }
  async requeueFailed() {
    await db.transaction('rw', db.outbox, async () => {
      await db.outbox.bulkPut((await db.outbox.where('status').equals('failed').toArray()).map(toPending))
    })
  }
}
