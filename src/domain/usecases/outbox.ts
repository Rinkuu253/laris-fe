import { uuidv7 } from '@/core/lib/id'
import { toLocalIso } from '@/core/lib/date'
import type { OutboxEntry, OutboxType } from '../entities/sync'

let last = 0

/** Entri antrean baru. Waktu di ID selalu naik, supaya urutan kirim sama dengan urutan dibuat. */
export function newOutboxEntry(type: OutboxType, entityId: string, payload: unknown, now = Date.now()): OutboxEntry {
  last = Math.max(now, last + 1)
  return { id: uuidv7(last), type, entityId, payload, createdAt: toLocalIso(new Date(now)), attempts: 0, nextAttemptAt: 0, status: 'pending' }
}
