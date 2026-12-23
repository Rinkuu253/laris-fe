import { create } from 'zustand'
import { container } from '@/di/container'
import { pullCatalog, pushOutbox } from '@/domain/usecases/sync'
import { db } from '@/data/db/database'
import { CURSOR_KEY } from '@/data/repositories/catalog-local'
import { errorMessage } from '@/core/lib/result'
import { applyPulledExtras } from './pulled'

interface SyncState {
  online: boolean
  syncing: boolean
  pending: number
  failed: number
  oldestPendingAt: string | null
  lastSyncAt: string | null
  lastError: string | null
  setOnline: (v: boolean) => void
  refreshCounts: () => Promise<void>
  /** `retryFailed`: transaksi yang ditolak server ikut dicoba lagi. */
  syncNow: (opts?: { pull?: boolean; retryFailed?: boolean }) => Promise<void>
}

/** Status sinkron untuk ikon di pojok layar. Yang menentukan online adalah berhasilnya panggilan server. */
export const useSyncStore = create<SyncState>()((set, get) => ({
  online: typeof navigator !== 'undefined' ? navigator.onLine : true,
  syncing: false,
  pending: 0,
  failed: 0,
  oldestPendingAt: null,
  lastSyncAt: null,
  lastError: null,
  setOnline: (online) => set({ online }),
  refreshCounts: async () => {
    const c = container()
    const [pending, failed, oldestPendingAt] = await Promise.all([
      c.outbox.pendingCount(),
      db.outbox.where('status').equals('failed').count(),
      c.outbox.oldestPendingAt(),
    ])
    set({ pending, failed, oldestPendingAt })
  },
  syncNow: async (opts = {}) => {
    if (get().syncing) return
    set({ syncing: true })
    const run = async () => {
      const c = container()
      const deps = { gateway: c.sync, outbox: c.outbox, catalog: c.catalog, orders: c.orders, applyExtra: applyPulledExtras }
      try {
        if (opts.pull) {
          const since = ((await db.kv.get(CURSOR_KEY))?.value as string | undefined) ?? null
          await pullCatalog(deps, since)
        }
        if (opts.retryFailed) await c.outbox.requeueFailed()
        await pushOutbox(deps)
        set({ online: true, lastSyncAt: new Date().toISOString(), lastError: null })
      } catch (e) {
        set({ online: false, lastError: errorMessage(e) })
      }
    }
    try {
      // Web Locks: hanya satu tab yang mengirim antrean.
      if (navigator.locks) await navigator.locks.request('laris-sync', { ifAvailable: true }, async (lock) => (lock ? run() : undefined))
      else await run()
    } finally {
      set({ syncing: false })
      await get().refreshCounts()
    }
  },
}))
