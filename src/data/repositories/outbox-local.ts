import { db } from '../db/database'
import type { OutboxEntry } from '@/domain/entities/sync'
import type { OutboxRepository } from '@/domain/repositories'

export class OutboxLocalRepository implements OutboxRepository {
  async due(now: number, limit: number) {
    const rows = await db.outbox.where('status').equals('pending').filter((e) => e.nextAttemptAt <= now).toArray()
    // UUIDv7 berurutan waktu: urutan per order terjaga (paid sebelum voided).
    return rows.sort((a, b) => a.id.localeCompare(b.id)).slice(0, limit)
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
}
