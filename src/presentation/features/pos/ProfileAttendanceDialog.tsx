import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Button, Dialog, Icon, keypadKeyClass } from '../../components/ui'
import { useCashierStore } from '../../stores/cashier-store'
import { useSessionStore } from '../../stores/session-store'
import { todayAttendanceOf, useAttendanceStore } from '../../stores/attendance-store'
import { container } from '@/di/container'
import { roleLabel, type Employee } from '@/domain/entities/employee'
import { verifyPin } from '@/domain/usecases/verify-pin'
import { demoPinHint } from '@/data/demo/seed'
import { clock, longDate } from '@/core/lib/date'
import { cn } from '@/core/lib/cn'

type View = 'menu' | 'absensi' | 'switch' | 'pin'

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
 * - Ganti petugas: pilih karyawan lalu wajib masukkan PIN 4 digit (sama seperti layar PIN lama)
 */
export function ProfileAttendanceDialog({ open, onClose, onToast }: Props) {
  const [view, setView] = useState<View>('menu')
  const [targetEmp, setTargetEmp] = useState<Employee | null>(null)
  const [pin, setPin] = useState('')
  const [wrong, setWrong] = useState(false)
  const [checking, setChecking] = useState(false)
  const [now, setNow] = useState(() => new Date())

  const tenant = useSessionStore((s) => s.auth?.tenant.name ?? 'Laris')
  const mode = useSessionStore((s) => s.mode)
  const cashierStore = useCashierStore()
  const cashier = cashierStore.cashier
  const employees = useLiveQuery(() => container().catalog.employees(), []) ?? []
  const { records, clockIn, clockOut } = useAttendanceStore()

  const handleClose = () => {
    setView('menu')
    setTargetEmp(null)
    setPin('')
    setWrong(false)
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
  const locked = cashierStore.lockedUntil > now.getTime()

  const title =
    view === 'absensi'
      ? 'Absensi karyawan'
      : view === 'switch'
        ? 'Ganti petugas'
        : view === 'pin'
          ? `PIN untuk ${targetEmp?.name ?? '-'}`
          : 'Profil petugas'

  const description =
    view === 'absensi'
      ? 'Tercatat di perangkat untuk laporan absensi karyawan.'
      : view === 'switch'
        ? 'Pilih karyawan lalu masukkan PIN 4 digit untuk mulai bertugas.'
        : view === 'pin'
          ? `Masukkan PIN 4 digit ${targetEmp?.name ?? ''}${mode === 'demo' && targetEmp && demoPinHint(targetEmp) ? ` (PIN demo: ${demoPinHint(targetEmp)})` : ''}.`
          : 'Kelola absensi atau ganti petugas yang sedang bertugas.'

  const handleClockAction = () => {
    if (!isClockedIn) {
      const rec = clockIn(cashier)
      onToast(`Absen Masuk ${cashier.name} tercatat pukul ${rec.clockIn}`)
    } else {
      const rec = clockOut(cashier.id)
      if (rec?.clockOut) onToast(`Absen Pulang ${cashier.name} tercatat pukul ${rec.clockOut}`)
    }
  }

  const submitPin = async (full: string) => {
    if (!targetEmp) return
    setChecking(true)
    const ok = await verifyPin(targetEmp, full)
    setChecking(false)
    if (!ok) {
      cashierStore.registerFailure()
      setWrong(true)
      setPin('')
      return
    }
    cashierStore.signIn({ id: targetEmp.id, name: targetEmp.name, role: targetEmp.role })
    onToast(`Petugas aktif diganti ke ${targetEmp.name}`)
    handleClose()
  }

  const pressKey = (k: string) => {
    setWrong(false)
    if (locked || checking) return
    if (k === 'C') return setPin('')
    if (k === 'del') return setPin((p) => p.slice(0, -1))
    if (pin.length >= 4) return
    const next = pin + k
    setPin(next)
    if (next.length === 4) void submitPin(next)
  }

  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', 'del']

  return (
    <Dialog open={open} onClose={handleClose} title={title} description={description} className="max-w-[440px]">
      {view !== 'menu' && (
        <button
          type="button"
          onClick={() => {
            setPin('')
            setWrong(false)
            setView(view === 'pin' ? 'switch' : 'menu')
          }}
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
              onClick={() => setView('switch')}
              className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-card border border-line bg-card p-3.5 text-left transition hover:border-core hover:bg-core-soft/40 active:bg-sunken"
            >
              <div className="flex items-center gap-3">
                <span className="flex size-10 flex-none items-center justify-center rounded-control bg-core-soft text-core">
                  <Icon name="users" size={20} />
                </span>
                <div>
                  <div className="text-sm font-extrabold text-ink">Ganti petugas</div>
                  <div className="text-xs text-ink-muted">Pindah ke kasir atau karyawan lain dengan PIN</div>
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

      {view === 'switch' && (
        <div className="flex max-h-[340px] flex-col gap-2 overflow-y-auto overscroll-contain">
          {employees
            .filter((e) => e.active)
            .map((e) => {
              const active = e.id === cashier.id
              const rec = todayAttendanceOf(records, e.id)
              const absTxt = rec && !rec.clockOut ? `Masuk ${rec.clockIn.slice(0, 5)}` : rec?.clockOut ? `Pulang ${rec.clockOut.slice(0, 5)}` : 'Belum absen'
              const hint = mode === 'demo' ? demoPinHint(e) : undefined
              return (
                <button
                  key={e.id}
                  type="button"
                  onClick={() => {
                    if (active) {
                      handleClose()
                      return
                    }
                    setTargetEmp(e)
                    setPin('')
                    setWrong(false)
                    setView('pin')
                  }}
                  className={cn(
                    'flex w-full cursor-pointer items-center justify-between gap-3 rounded-control border-2 p-3 text-left transition',
                    active ? 'border-brand bg-brand-soft' : 'border-line bg-card hover:bg-page active:bg-sunken',
                  )}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex size-9 flex-none items-center justify-center rounded-full bg-core-soft text-xs font-extrabold text-core">
                      {initialsOf(e.name)}
                    </span>
                    <div className="min-w-0">
                      <div className="truncate text-sm font-extrabold text-ink">{e.name}</div>
                      <div className="text-xs text-ink-muted">
                        {roleLabel[e.role]} · {absTxt}
                        {hint ? ` · PIN ${hint}` : ''}
                      </div>
                    </div>
                  </div>
                  {active ? (
                    <span className="flex-none rounded-badge bg-brand px-2 py-0.5 text-[11px] font-bold text-white">Aktif</span>
                  ) : (
                    <Icon name="chevronRight" size={16} className="text-ink-muted" />
                  )}
                </button>
              )
            })}
        </div>
      )}

      {view === 'pin' && targetEmp && (
        <div className="flex flex-col items-center gap-3">
          <div className="flex items-center gap-4 py-1" aria-label={`${pin.length} dari 4 digit terisi`}>
            {[0, 1, 2, 3].map((i) => (
              <span
                key={i}
                className={cn(
                  'size-4 rounded-full border-2 transition',
                  wrong ? 'border-danger' : 'border-brand',
                  i < pin.length && 'bg-brand',
                )}
              />
            ))}
          </div>
          <p className={cn('m-0 min-h-5 text-center text-xs', wrong || locked ? 'font-bold text-danger' : 'text-ink-muted')}>
            {locked
              ? `Terkunci sampai ${clock(new Date(cashierStore.lockedUntil))}.`
              : wrong
                ? `PIN salah. Sisa ${5 - cashierStore.failedAttempts} percobaan.`
                : 'Masukkan 4 digit PIN karyawan.'}
          </p>
          <div className="grid w-full max-w-[280px] grid-cols-3 gap-2">
            {keys.map((k) => (
              <button
                key={k}
                type="button"
                disabled={locked || checking}
                onClick={() => pressKey(k)}
                className={cn(
                  keypadKeyClass,
                  'h-12 text-lg',
                  /\d/.test(k) ? 'bg-page text-ink' : 'bg-card text-sm text-ink-soft',
                )}
              >
                {k === 'del' ? <Icon name="backspace" size={20} /> : k}
              </button>
            ))}
          </div>
        </div>
      )}
    </Dialog>
  )
}
