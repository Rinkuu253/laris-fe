import { container } from '@/di/container'
import { endedMessage } from '@/domain/entities/employee-session'
import { reconcileOfflineClaim } from '@/domain/usecases/employee-session'
import { isAppError } from '@/core/lib/result'
import { useCashierStore } from './cashier-store'
import { useSessionStore } from './session-store'

let running = false

/**
 * Satu siklus sesi karyawan, dipanggil bersama sinkron (±30 detik dan saat online):
 * 1. akhiri di server sesi yang sudah keluar saat offline;
 * 2. klaim login yang terjadi saat offline (login terakhir menang);
 * 3. heartbeat; bila server bilang sesi berakhir (masuk di perangkat lain, dikeluarkan pemilik,
 *    dinonaktifkan, perangkat dicabut), kunci layar dan tampilkan alasannya di layar PIN.
 */
export async function syncEmployeeSession() {
  const gw = container().employeeSessions
  if (!gw || running || !useSessionStore.getState().deviceToken) return
  running = true
  const store = useCashierStore.getState
  try {
    for (const id of store().pendingEnds) {
      try {
        await gw.end(id)
        store().dropPendingEnd(id)
      } catch (e) {
        // 4xx (sudah berakhir/tidak dikenal): buang. Jaringan/5xx: coba lagi nanti.
        if (isAppError(e) && e.status && e.status < 500) store().dropPendingEnd(id)
        else return
      }
    }

    const { cashier, session } = store()
    if (!cashier || !session) return
    const same = () => store().cashier?.id === cashier.id && store().session?.startedAt === session.startedAt

    if (!session.id) {
      const r = await reconcileOfflineClaim(gw, { employeeId: cashier.id, startedAt: session.startedAt })
      if (!same()) {
        // Karyawan sudah keluar selama klaim berjalan: akhiri sesi yang baru dibuat.
        if (r.kind === 'ok') await gw.end(r.session.id).catch(() => undefined)
        return
      }
      if (r.kind === 'ok') store().setSessionId(r.session.id)
      else if (r.kind === 'lost') store().kick(`${r.other.employeeName} masuk di perangkat ${r.other.device.name} (${r.other.device.code}) lebih baru, jadi keluar dari perangkat ini.`)
      else if (r.kind === 'denied') store().kick(r.message)
      return
    }

    try {
      const s = await gw.heartbeat(session.id)
      if (!s.active && same()) store().kick(endedMessage(s))
    } catch (e) {
      if (isAppError(e) && e.status === 404 && same()) store().kick('Sesi karyawan tidak dikenal server. Masukkan PIN lagi.')
    }
  } finally {
    running = false
  }
}
