import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button, Dialog, Icon } from '../../components/ui'
import { useCashierStore } from '../../stores/cashier-store'
import { useSessionStore } from '../../stores/session-store'
import { todayAttendanceOf, useAttendanceStore } from '../../stores/attendance-store'
import { roleLabel } from '@/domain/entities/employee'
import { longDate } from '@/core/lib/date'
import { cn } from '@/core/lib/cn'

type View = 'menu' | 'absensi'

interface Props {
  open: boolean
  onClose: () => void
  onToast: (msg: string) => void
}

const formatHms = (d: Date) => {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`
}

const initialsOf = (name: string) => {
  const parts = name.trim().split(/\s+/)
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase()
  return name.slice(0, 2).toUpperCase() || 'KS'
}

/**
 * Pop-up Profil Petugas:
 * - Absensi: nama lengkap, tanggal, jam live (jam:menit:detik), 1 tombol Absen Masuk -> Absen Pulang
 * - Kunci dan ganti pengguna: mengunci layar kasir lalu membawa ke halaman PIN (/pin) seperti versi lama
 */
export function ProfileAttendanceDialog({ open, onClose, onToast }: Props) {
  const navigate = useNavigate()
  const [view, setView] = useState<View>('menu')
  const [now, setNow] = useState(() => new Date())

  const tenant = useSessionStore((s) => s.auth?.tenant.name ?? 'Laris')
  const cashier = useCashierStore((s) => s.cashier)
  const lock = useCashierStore((s) => s.lock)
  const { records, clockIn, clockOut } = useAttendanceStore()

  const handleClose = () => {
    setView('menu')
    onClose()
  }

  useEffect(() => {
    if (!open) return
    const id = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(id)
  }, [open])

  if (!cashier) return null

  const todayRec = todayAttendanceOf(records, cashier.id)
  const isClockedIn = !!todayRec && !todayRec.clockOut
  const isDoneToday = !!todayRec && !!todayRec.clockOut

  const title = view === 'absensi' ? 'Absensi karyawan' : 'Profil petugas'
  const description =
    view === 'absensi'
      ? 'Tercatat di perangkat untuk laporan absensi karyawan.'
      : 'Kelola absensi atau kunci layar untuk mengganti pengguna.'

  const handleClockAction = () => {
    if (!isClockedIn) {
      const rec = clockIn(cashier)
      onToast(`Absen Masuk ${cashier.name} tercatat pukul ${rec.clockIn}`)
    } else {
      const rec = clockOut(cashier.id)
      if (rec?.clockOut) onToast(`Absen Pulang ${cashier.name} tercatat pukul ${rec.clockOut}`)
    }
  }

  const handleLockAndSwitch = () => {
    handleClose()
    lock()
    navigate('/pin', { replace: true })
  }

  return (
    <Dialog open={open} onClose={handleClose} title={title} description={description} className="max-w-[440px]">
      {view === 'absensi' && (
        <button
          type="button"
          onClick={() => setView('menu')}
          className="-mt-2 mb-1 inline-flex h-9 cursor-pointer items-center gap-1 self-start rounded-control border-0 bg-transparent px-1 text-xs font-bold text-brand hover:bg-brand-soft"
        >
          <Icon name="back" size={16} /> Kembali
        </button>
      )}

      {view === 'menu' && (
        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-3 rounded-card bg-page p-3.5">
            <span className="flex size-11 flex-none items-center justify-center rounded-full bg-core-soft text-sm font-extrabold text-core">
              {initialsOf(cashier.name)}
            </span>
            <div className="min-w-0 flex-1">
              <div className="truncate text-[15px] font-extrabold text-ink">{cashier.name}</div>
              <div className="text-xs text-ink-muted">
                {roleLabel[cashier.role]} · {tenant}
              </div>
            </div>
            <span
              className={cn(
                'flex-none rounded-badge px-2 py-0.5 text-[11px] font-bold',
                isClockedIn
                  ? 'bg-success-soft text-success'
                  : isDoneToday
                    ? 'bg-sunken text-ink-soft'
                    : 'bg-warning-soft text-warning',
              )}
            >
              {isClockedIn ? `Masuk ${todayRec.clockIn.slice(0, 5)}` : isDoneToday ? `Pulang ${todayRec.clockOut?.slice(0, 5)}` : 'Belum absen'}
            </span>
          </div>

          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={() => setView('absensi')}
              className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-card border border-line bg-card p-3.5 text-left transition hover:border-brand hover:bg-brand-soft/40 active:bg-sunken"
            >
              <div className="flex items-center gap-3">
                <span className="flex size-10 flex-none items-center justify-center rounded-control bg-brand-soft text-brand">
                  <Icon name="history" size={20} />
                </span>
                <div>
                  <div className="text-sm font-extrabold text-ink">Absensi</div>
                  <div className="text-xs text-ink-muted">Catat jam masuk / pulang untuk laporan</div>
                </div>
              </div>
              <Icon name="chevronRight" size={16} className="text-ink-muted" />
            </button>

            <button
              type="button"
              onClick={handleLockAndSwitch}
              className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-card border border-line bg-card p-3.5 text-left transition hover:border-core hover:bg-core-soft/40 active:bg-sunken"
            >
              <div className="flex items-center gap-3">
                <span className="flex size-10 flex-none items-center justify-center rounded-control bg-core-soft text-core">
                  <Icon name="lock" size={20} />
                </span>
                <div>
                  <div className="text-sm font-extrabold text-ink">Kunci dan ganti pengguna</div>
                  <div className="text-xs text-ink-muted">Kunci layar kasir dan pindah ke halaman PIN</div>
                </div>
              </div>
              <Icon name="chevronRight" size={16} className="text-ink-muted" />
            </button>
          </div>
        </div>
      )}

      {view === 'absensi' && (
        <div className="flex flex-col gap-4">
          <div className="flex flex-col items-center gap-1.5 rounded-card border border-line bg-page p-4 text-center">
            <div className="text-base font-extrabold text-ink">{cashier.name}</div>
            <div className="text-xs font-semibold text-ink-muted">
              {roleLabel[cashier.role]} · {longDate(now)}
            </div>
            <div className="pt-1 font-mono text-[34px] font-extrabold tracking-tight text-ink tabular-nums">
              {formatHms(now)}
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1 text-xs">
              <span className="rounded-badge border border-line bg-card px-2.5 py-1 font-semibold text-ink-soft">
                Masuk: <strong className="text-success">{todayRec?.clockIn ?? '—'}</strong>
              </span>
              <span className="rounded-badge border border-line bg-card px-2.5 py-1 font-semibold text-ink-soft">
                Pulang: <strong className="text-danger">{todayRec?.clockOut ?? '—'}</strong>
              </span>
            </div>
          </div>

          {isDoneToday ? (
            <div className="flex flex-col gap-2.5">
              <div className="rounded-control bg-success-soft px-3.5 py-2.5 text-center text-xs font-bold text-success">
                Absensi masuk &amp; pulang hari ini sudah tercatat.
              </div>
              <Button size="lg" variant="secondary" block onClick={() => handleClockAction()}>
                Absen Masuk shift berikutnya
              </Button>
            </div>
          ) : isClockedIn ? (
            <Button size="xl" variant="danger" block onClick={handleClockAction}>
              Absen Pulang
            </Button>
          ) : (
            <Button size="xl" variant="primary" block onClick={handleClockAction}>
              Absen Masuk
            </Button>
          )}
        </div>
      )}
    </Dialog>
  )
}
