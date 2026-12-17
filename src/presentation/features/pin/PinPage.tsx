import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { LogoMark } from '../../components/brand/Logo'
import { Card, Icon, Pill, keypadKeyClass } from '../../components/ui'
import { SyncBadge } from '../../components/layout/SyncBadge'
import { useCashierStore } from '../../stores/cashier-store'
import { useSessionStore } from '../../stores/session-store'
import { useClock } from '../../hooks/useClock'
import { container } from '@/di/container'
import { canAccessAdminRoute, PIN_LENGTH, roleLabel, type Employee } from '@/domain/entities/employee'
import { verifyPin } from '@/domain/usecases/verify-pin'
import { openShift } from '@/domain/usecases/shift'
import { clock, longDate } from '@/core/lib/date'
import { cn } from '@/core/lib/cn'
import { demoPinHint } from '@/data/demo/seed'
import { useKasirTouchMode } from '../../hooks/useKasirTouchMode'
import { refreshOnboardingStatus } from '../../stores/workspace'
import { Button, Dialog } from '../../components/ui'
import { claimEmployeeSession } from '@/domain/usecases/employee-session'
import type { EmployeeSession } from '@/domain/entities/employee-session'
import type { CashierSession } from '../../stores/cashier-store'

/** Login karyawan dengan PIN 6 digit, dicek di perangkat (offline). */
export function PinPage() {
  useKasirTouchMode()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  // Tujuan setelah PIN, mis. /admin. Hanya jalur /admin yang diterima.
  const ke = params.get('ke')
  const adminTarget = ke && ke.startsWith('/admin') ? ke : null
  const [denied, setDenied] = useState(false)
  const location = useLocation()
  const lockOnArrive = (location.state as { lock?: boolean } | null)?.lock
  useEffect(() => {
    if (lockOnArrive) useCashierStore.getState().lock()
  }, [lockOnArrive])
  const now = useClock()
  const { device, mode, auth } = useSessionStore()
  const cashier = useCashierStore()
  const employees = useLiveQuery(() => container().catalog.employees(), []) ?? []
  const [selId, setSelId] = useState<string | null>(null)
  const [pin, setPin] = useState('')
  const [checking, setChecking] = useState(false)
  const [wrong, setWrong] = useState(false)
  /** Karyawan masih aktif di perangkat lain: konfirmasi ambil alih. */
  const [conflict, setConflict] = useState<{ employee: Employee; other: EmployeeSession; startedAt: string } | null>(null)
  const [claimError, setClaimError] = useState<string | null>(null)

  const sel = employees.find((e) => e.id === selId) ?? employees[0]
  const locked = cashier.lockedUntil > now.getTime()

  const submit = async (full: string) => {
    if (!sel) return
    setChecking(true)
    const ok = await verifyPin(sel, full)
    setChecking(false)
    if (!ok) {
      cashier.registerFailure()
      setWrong(true)
      setPin('')
      return
    }
    if (adminTarget && !canAccessAdminRoute(sel.role, adminTarget)) {
      // PIN benar tapi peran tidak punya akses ke halaman ini. Tidak dihitung sebagai PIN salah.
      setDenied(true)
      setPin('')
      return
    }
    await startSession(sel, new Date().toISOString(), false)
  }

  /**
   * Sesi karyawan di server (dua lapis sesi): satu karyawan hanya boleh aktif di satu perangkat.
   * Offline: tetap masuk, klaim dikirim saat online (login terakhir menang).
   */
  const startSession = async (emp: Employee, startedAt: string, force: boolean) => {
    const gw = container().employeeSessions
    let session: CashierSession | null = null
    if (gw) {
      setChecking(true)
      const r = await claimEmployeeSession(gw, { employeeId: emp.id, startedAt, force })
      setChecking(false)
      if (r.kind === 'conflict') {
        setPin('')
        setConflict({ employee: emp, other: r.other, startedAt })
        return
      }
      if (r.kind === 'denied') {
        setPin('')
        setClaimError(r.message)
        return
      }
      session = { id: r.kind === 'ok' ? r.session.id : null, startedAt }
    }
    setConflict(null)
    await enter(emp, session)
  }

  const enter = async (sel: Employee, session: CashierSession | null) => {
    cashier.signIn({ id: sel.id, name: sel.name, role: sel.role }, session)
    if (adminTarget) {
      navigate(adminTarget, { replace: true })
      return
    }
    const current = device ? await container().shifts.current(device.id) : null
    if (current) {
      cashier.setShift(current.id, current.openedAt)
      navigate('/kasir', { replace: true })
    } else if (device) {
      // Modal kas awal dipindah ke halaman Rekap Kas; buka shift otomatis dengan modal awal Rp0 (dapat diubah di Rekap Kas).
      const opened = await openShift(container().shifts, { employeeId: sel.id, deviceId: device.id, openingCash: 0 })
      cashier.setShift(opened.id, opened.openedAt)
      navigate('/kasir', { replace: true })
    }
  }

  const press = (d: string) => {
    setWrong(false)
    setDenied(false)
    setClaimError(null)
    if (locked || checking || pin.length >= PIN_LENGTH) return
    const next = pin + d
    setPin(next)
    if (next.length === PIN_LENGTH) void submit(next)
  }

  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', 'del']

  // Keyboard fisik (tablet dengan keyboard/numpad) tetap bisa dipakai.
  const pressRef = useRef(press)
  useEffect(() => {
    pressRef.current = press
  })
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
      if (/^\d$/.test(e.key)) pressRef.current(e.key)
      else if (e.key === 'Backspace') setPin((p) => p.slice(0, -1))
      else if (e.key === 'Escape') setPin('')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <div className="flex min-h-dvh flex-col bg-page md:h-dvh md:overflow-hidden">
      <header className="flex h-12 flex-none flex-wrap items-center justify-between gap-2 border-b border-line bg-card px-4 pt-[env(safe-area-inset-top)] lg:h-14 lg:px-7">
        <div className="flex items-center gap-2.5">
          <LogoMark size={26} />
          <div className="flex flex-col leading-tight">
            <span className="text-sm font-extrabold lg:text-base">{auth?.tenant.name ?? 'Laris'}</span>
            <span className="text-[11px] text-ink-muted lg:text-[13px]">
              {device?.name} · {device?.code}
            </span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {mode === 'demo' && <Pill tone="core">{useSessionStore.getState().auth?.tenant.id === 'demo-tenant' ? 'Mode demo' : 'Data lokal'}</Pill>}
          <SyncBadge />
          <span className="text-xs text-ink-muted lg:text-[13px]">
            {longDate(now)} · {clock(now)}
          </span>
        </div>
      </header>

      <main className="mx-auto grid w-full max-w-[1060px] flex-1 grid-cols-1 content-center items-center gap-4 px-4 py-3 md:min-h-0 md:grid-cols-12 md:gap-6 md:px-6 lg:gap-8 lg:px-8">
        <section className="flex min-w-0 flex-col gap-3 md:col-span-7 lg:gap-5">
          <div className="flex flex-col gap-1">
            <h1 className="m-0 text-xl font-extrabold tracking-tight lg:text-[28px]">Siapa yang bertugas?</h1>
            <p className="m-0 text-xs text-ink-muted lg:text-[15px]">
              {adminTarget ? 'Dashboard dan pengaturan hanya untuk pemilik atau supervisor. Pilih nama, lalu masukkan PIN.' : 'Pilih nama, lalu masukkan PIN 6 digit.'}
            </p>
            {cashier.notice && (
              <p className="m-0 rounded-control bg-warning-soft px-3 py-2 text-xs font-semibold text-ink lg:text-sm" role="alert">
                {cashier.notice}
              </p>
            )}
            {claimError && <p className="m-0 text-xs font-semibold text-danger lg:text-sm" role="alert">{claimError}</p>}
            {denied && <p className="m-0 text-xs font-semibold text-danger lg:text-sm" role="alert">PIN ini milik kasir. Dashboard dan pengaturan hanya untuk pemilik atau supervisor.</p>}
            {adminTarget && (
              <Link to="/pin" replace className="inline-flex min-h-8 items-center self-start text-xs font-semibold lg:min-h-11 lg:text-sm" onClick={() => setDenied(false)}>
                Batal, masuk ke kasir saja
              </Link>
            )}
          </div>
          {employees.length === 0 ? (
            <NoEmployees canSetup={!!auth} />
          ) : (
            <div className="scroll-touch grid max-h-[260px] grid-cols-2 gap-2.5 overflow-y-auto pr-0.5 lg:max-h-none lg:gap-3">
              {employees.map((e) => (
                <StaffButton
                  key={e.id}
                  e={e}
                  on={e.id === sel?.id}
                  hint={mode === 'demo' ? demoPinHint(e) : undefined}
                  onClick={() => {
                    setSelId(e.id)
                    setPin('')
                    setWrong(false)
                  }}
                />
              ))}
            </div>
          )}
          <Link to="/masuk" className="inline-flex min-h-8 items-center self-start text-xs font-semibold text-brand lg:min-h-11 lg:text-sm">
            Ganti akun kafe atau perangkat
          </Link>
        </section>

        <Card className="flex min-w-0 flex-col gap-3 p-4 md:col-span-5 lg:gap-5 lg:p-7">
          <div className="flex flex-col items-center gap-0.5 text-center">
            <span className="text-xs text-ink-muted lg:text-sm">PIN untuk</span>
            <span className="text-lg font-extrabold lg:text-[22px]">{sel?.name ?? '-'}</span>
          </div>
          <div className="flex justify-center gap-3.5 lg:gap-4" aria-label={`${pin.length} dari ${PIN_LENGTH} digit terisi`} role="status">
            {Array.from({ length: PIN_LENGTH }, (_, i) => i).map((i) => (
              <span key={i} className={cn('size-4 rounded-full border-2 lg:size-[18px]', wrong ? 'border-danger' : 'border-brand', i < pin.length && 'bg-brand')} />
            ))}
          </div>
          <div className="grid grid-cols-3 gap-2 lg:gap-3">
            {keys.map((k) => (
              <button
                key={k}
                type="button"
                disabled={locked || checking || !sel}
                aria-label={k === 'C' ? 'Hapus semua' : k === 'del' ? 'Hapus satu digit' : `Angka ${k}`}
                onClick={() => (k === 'C' ? setPin('') : k === 'del' ? setPin(pin.slice(0, -1)) : press(k))}
                className={cn(keypadKeyClass, 'h-12 text-xl lg:h-[68px] lg:text-2xl', /\d/.test(k) ? 'bg-page text-ink' : 'bg-card text-xs text-ink-soft lg:text-[15px]')}
              >
                {k === 'C' ? 'Hapus' : k === 'del' ? <Icon name="backspace" size={20} /> : k}
              </button>
            ))}
          </div>
          <p className={cn('m-0 text-center text-[11px] lg:text-[13px]', wrong || locked ? 'font-semibold text-danger' : 'text-ink-muted')} role="alert">
            {locked
              ? `Perangkat terkunci sampai ${clock(new Date(cashier.lockedUntil))}.`
              : wrong
                ? `PIN salah. Sisa ${5 - cashier.failedAttempts} percobaan.`
                : 'Salah 5 kali, perangkat terkunci 5 menit.'}
          </p>
        </Card>
      </main>

      <Dialog
        open={!!conflict}
        onClose={() => setConflict(null)}
        title={`${conflict?.employee.name ?? ''} sedang masuk di perangkat lain`}
        description={
          conflict
            ? `${conflict.other.device.name} (${conflict.other.device.code}) sejak ${clock(new Date(conflict.other.startedAt))}. Satu karyawan hanya boleh masuk di satu perangkat. Bila lanjut, ${conflict.employee.name} keluar dari perangkat itu; shift dan transaksinya di sana tetap aman.`
            : undefined
        }
      >
        <div className="flex flex-col gap-2 sm:flex-row-reverse">
          <Button size="lg" loading={checking} onClick={() => conflict && void startSession(conflict.employee, conflict.startedAt, true)}>
            Keluarkan dari sana, masuk di sini
          </Button>
          <Button size="lg" variant="soft" onClick={() => setConflict(null)} disabled={checking}>
            Batal
          </Button>
        </div>
      </Dialog>
    </div>
  )
}

function StaffButton({ e, on, hint, onClick }: { e: Employee; on: boolean; hint?: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className={cn(
        'flex min-h-[60px] cursor-pointer items-center gap-2.5 rounded-control border-2 px-3 py-2 text-left text-ink transition-transform select-none active:scale-[0.98] lg:min-h-[76px] lg:gap-3.5 lg:px-4 lg:py-3',
        on ? 'border-brand bg-brand-soft' : 'border-line bg-card active:bg-sunken',
      )}
    >
      <span className={cn('flex size-9 flex-none items-center justify-center rounded-full text-sm font-extrabold lg:size-11 lg:text-lg', on ? 'bg-brand text-white' : 'bg-sunken text-ink-soft')}>
        {e.name[0]}
      </span>
      <span className="flex min-w-0 flex-col items-start gap-0.5">
        <span className="truncate text-sm font-bold lg:text-base">{e.name}</span>
        <span className="truncate text-[11px] text-ink-muted lg:text-[13px]">
          {roleLabel[e.role]}
          {hint ? ` · PIN ${hint}` : ''}
        </span>
      </span>
    </button>
  )
}

/** Belum ada karyawan: akun baru (atau akun lama tanpa PIN pemilik) diarahkan ke onboarding. */
function NoEmployees({ canSetup }: { canSetup: boolean }) {
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const setup = async () => {
    setBusy(true)
    setMsg(null)
    const need = await refreshOnboardingStatus()
    setBusy(false)
    if (need) navigate('/mulai', { replace: true })
    else if (need === null) setMsg('Tidak tersambung ke server. Periksa internet lalu coba lagi.')
    else setMsg('Akun ini sudah selesai disiapkan. Tambah karyawan dan PIN di Dashboard > Karyawan dari perangkat yang sudah masuk, atau tunggu sinkron.')
  }
  return (
    <Card className="flex flex-col gap-3 p-4 text-xs text-ink-muted lg:text-sm">
      <span>Belum ada karyawan di perangkat ini. Bila akun kafe ini baru, buat PIN pemilik dulu.</span>
      {canSetup && (
        <Button size="lg" className="self-start" loading={busy} onClick={setup}>
          Buat PIN pemilik
        </Button>
      )}
      {msg && <span className="font-semibold text-danger">{msg}</span>}
    </Card>
  )
}
