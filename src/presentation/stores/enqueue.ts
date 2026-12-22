import { container } from '@/di/container'
import { newOutboxEntry } from '@/domain/usecases/outbox'
import type { OutboxType } from '@/domain/entities/sync'
import { useSyncStore } from './sync-store'

/** Masukkan ke antrean lalu coba kirim. Tidak pernah menahan layar kasir. */
export function enqueue(type: OutboxType, entityId: string, payload: unknown): void {
  const entry = newOutboxEntry(type, entityId, payload)
  void container()
    .outbox.add(entry)
    .then(() => useSyncStore.getState().syncNow())
    .catch((e) => console.error('Gagal memasukkan antrean', type, e))
}
