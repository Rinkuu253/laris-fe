import type { OutboxEntry, PullResult, PushResult } from '../entities/sync'
import type { CatalogRepository, OrderRepository, OutboxRepository, SyncGateway } from '../repositories'

/** Jeda bertingkat setelah gagal: 5 dtk, 15 dtk, 1 mnt, lalu tetap 5 mnt. */
export const backoffMs = (attempts: number): number => [5_000, 15_000, 60_000][attempts - 1] ?? 300_000

/** Terapkan jawaban server per entri. ok/duplicate/conflict = terkirim; rejected = butuh perhatian manusia. */
export function applyPushResults(entries: OutboxEntry[], results: PushResult[], now: number): OutboxEntry[] {
  const byId = new Map(results.map((r) => [r.id, r]))
  return entries.map((e) => {
    const r = byId.get(e.id)
    if (!r) return { ...e, attempts: e.attempts + 1, nextAttemptAt: now + backoffMs(e.attempts + 1) }
    if (r.status === 'rejected') return { ...e, status: 'failed', lastError: r.reason ?? 'Ditolak server' }
    return { ...e, status: 'sent' }
  })
}

export function markRetry(entries: OutboxEntry[], error: string, now: number): OutboxEntry[] {
  return entries.map((e) => ({ ...e, attempts: e.attempts + 1, nextAttemptAt: now + backoffMs(e.attempts + 1), lastError: error }))
}

export interface SyncDeps {
  gateway: SyncGateway
  outbox: OutboxRepository
  catalog: CatalogRepository
  orders: OrderRepository
  /** Data tarik yang disimpan di luar katalog (pajak, pesanan tersimpan, absensi). */
  applyExtra?: (result: PullResult, since: string | null) => Promise<void>
}

/** Kirim antrean yang jatuh tempo. Entri dikirim berurutan menurut ID (UUIDv7 = urutan waktu). */
export async function pushOutbox(deps: SyncDeps, now = Date.now()): Promise<{ sent: number; failed: number }> {
  const due = await deps.outbox.due(now, 50)
  if (due.length === 0) return { sent: 0, failed: 0 }
  try {
    const results = await deps.gateway.push(due)
    const updated = applyPushResults(due, results, now)
    await deps.outbox.update(updated)
    const sentOrders = updated.filter((e) => e.status === 'sent' && e.type === 'order.paid').map((e) => e.entityId)
    if (sentOrders.length) await deps.orders.markSynced(sentOrders)
    const entityIds = new Map(due.map((e) => [e.id, e.entityId]))
    const renumbered = results.flatMap((r) => (r.number && entityIds.has(r.id) ? [{ id: entityIds.get(r.id)!, number: r.number }] : []))
    if (renumbered.length) await deps.orders.renumber(renumbered)
    return { sent: updated.filter((e) => e.status === 'sent').length, failed: updated.filter((e) => e.status === 'failed').length }
  } catch (e) {
    await deps.outbox.update(markRetry(due, e instanceof Error ? e.message : 'Jaringan gagal', now))
    throw e
  }
}

export async function pullCatalog(deps: SyncDeps, since: string | null): Promise<string> {
  const result = await deps.gateway.pull(since)
  // Sebelum applyPull menyimpan cursor: bila gagal, tarikan berikutnya mengulang dari cursor lama.
  await deps.applyExtra?.(result, since)
  await deps.catalog.applyPull(result)
  // Order batal (void) tidak dihitung lagi di laporan, dashboard, dan rekap kas lokal.
  await deps.orders.markVoided(result.voidedOrders ?? [])
  // Data browser yang pernah terhapus memulai urutan dari 1 lagi: lanjutkan dari urutan terakhir di server.
  if (result.device) await deps.orders.raiseSequences(result.device.code, result.receiptSequences ?? [])
  // Versi server lama menjawab "duplicate" untuk transaksi yang ditolak, sehingga di sini tercatat terkirim.
  await deps.outbox.requeueSent((result.rejectedEntries ?? []).map((e) => e.id))
  return result.cursor
}
