import { Pill } from '../ui'
import { useSyncStore } from '../../stores/sync-store'
import { clock } from '@/core/lib/date'
import { useClock } from '../../hooks/useClock'

/** Ikon status di pojok layar: online, offline, sedang sinkron, dan jumlah transaksi belum terkirim. */
export function SyncBadge() {
  const { online, syncing, pending, failed, oldestPendingAt, lastSyncAt, syncNow } = useSyncStore()
  const now = useClock(60_000)
  const stale = oldestPendingAt && now.getTime() - new Date(oldestPendingAt).getTime() > 24 * 3600_000

  let tone: 'success' | 'warning' | 'danger' | 'brand' = 'success'
  let text = lastSyncAt ? `Tersinkron ${clock(new Date(lastSyncAt))}` : 'Online'
  if (syncing) {
    tone = 'brand'
    text = 'Menyinkronkan…'
  } else if (!online) {
    tone = 'warning'
    text = pending ? `Offline · ${pending} transaksi menunggu sinkron` : 'Offline · kasir tetap jalan'
  } else if (pending) {
    tone = 'warning'
    text = `${pending} transaksi menunggu sinkron`
  }
  if (failed) {
    tone = 'danger'
    text = `${failed} transaksi ditolak server, ketuk untuk kirim ulang`
  }
  if (stale) {
    tone = 'danger'
    text = 'Ada transaksi belum terkirim lebih dari 24 jam'
  }
  return (
    <button type="button" onClick={() => void syncNow({ pull: true, retryFailed: true })} className="cursor-pointer border-0 bg-transparent p-0" title="Sinkronkan sekarang">
      <Pill tone={tone} dot>
        {text}
      </Pill>
    </button>
  )
}
