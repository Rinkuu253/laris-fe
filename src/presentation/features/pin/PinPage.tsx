import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { LogoMark } from '../../components/brand/Logo'
import { Button, Card, Icon, MoneyField, Pill, keypadKeyClass } from '../../components/ui'
import { SyncBadge } from '../../components/layout/SyncBadge'
import { useCashierStore } from '../../stores/cashier-store'
import { useSessionStore } from '../../stores/session-store'
import { useClock } from '../../hooks/useClock'
import { container } from '@/di/container'
import { canAccessAdminRoute, roleLabel, type Employee } from '@/domain/entities/employee'
import { verifyPin } from '@/domain/usecases/verify-pin'
import { openShift } from '@/domain/usecases/shift'
import { clock, longDate } from '@/core/lib/date'
import { cn } from '@/core/lib/cn'
import { demoPinHint } from '@/data/demo/seed'
import { useKasirTouchMode } from '../../hooks/useKasirTouchMode'

/** Login karyawan dengan PIN 4 digit, dicek di perangkat (offline). */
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
  const [needShift, setNeedShift] = useState(false)
  const [openingCash, setOpeningCash] = useState(200_000)
  const [opening, setOpening] = useState(false)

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
    cashier.signIn({ id: sel.id, name: sel.name, role: sel.role })
    if (adminTarget) {
      navigate(adminTarget, { replace: true })
      return
    }
    const current = device ? await container().shifts.current(device.id) : null
    if (current) {
      cashier.setShift(current.id, current.openedAt)
      navigate('/kasir', { replace: true })
    } else setNeedShift(true)
  }

  const press = (d: string) => {
    setWrong(false)
    setDenied(false)
    if (locked || checking || pin.length >= 4) return
    const next = pin + d
    setPin(next)
    if (next.length === 4) void submit(next)
  }

  const startShift = async () => {
    if (!device || !sel) return
    setOpening(true)
    const s = await openShift(container().shifts, { employeeId: sel.id, deviceId: device.id, openingCash })
    cashier.setShift(s.id, s.openedAt)
    setOpening(false)
    navigate('/kasir', { replace: true })
  }

  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', 'del']

  // Keyboard fisik (tablet dengan keyboard/numpad) tetap bisa dipakai.
  const pressRef = useRef(press)
  useEffect(() => {
    pressRef.current = press
  })
  useEffect(() => {
    if (needShift) return
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
      if (/^\d$/.test(e.key)) pressRef.current(e.key)
      else if (e.key === 'Backspace') setPin((p) => p.slice(0, -1))
      else if (e.key === 'Escape') setPin('')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [needShift])

  return (
    <div className="flex min-h-dvh flex-col bg-page">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-card px-5 py-3 pt-[max(12px,env(safe-area-inset-top))] md:px-7">
        <div className="flex items-center gap-3">
          <LogoMark size={30} />
          <div className="flex flex-col">
            <span className="text-base font-extrabold">{auth?.tenant.name ?? 'Laris'}</span>
            <span className="text-[13px] text-ink-muted">
              {device?.name} · {device?.code}
            </span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {mode === 'demo' && <Pill tone="core">{useSessionStore.getState().auth?.tenant.id === 'demo-tenant' ? 'Mode demo' : 'Data lokal'}</Pill>}
          <SyncBadge />
          <span className="text-[13px] text-ink-muted">
            {longDate(now)} · {clock(now)}
          </span>
        </div>
      </header>

      <main className="flex flex-1 flex-wrap items-start justify-center content-center gap-6 px-5 py-6 md:gap-8 md:px-7 md:py-8 lg:items-center">
        <section className="flex max-w-[560px] min-w-0 flex-[1_1_420px] flex-col gap-5">
          <div className="flex flex-col gap-1.5">
            <h1 className="m-0 text-[28px] font-extrabold tracking-tight">Siapa yang bertugas?</h1>
            <p className="m-0 text-[15px] text-ink-muted">
              {adminTarget ? 'Dashboard dan pengaturan hanya untuk pemilik atau supervisor. Pilih nama, lalu masukkan PIN.' : 'Pilih nama, lalu masukkan PIN 4 digit.'}
            </p>
            {denied && <p className="m-0 text-sm font-semibold text-danger" role="alert">PIN ini milik kasir. Dashboard dan pengaturan hanya untuk pemilik atau supervisor.</p>}
            {adminTarget && (
              <Link to="/pin" replace className="inline-flex min-h-11 items-center self-start text-sm font-semibold" onClick={() => setDenied(false)}>
                Batal, masuk ke kasir saja
              </Link>
            )}
          </div>
          {employees.length === 0 ? (
            <Card className="text-sm text-ink-muted">Belum ada data karyawan di perangkat ini. Sambungkan ke internet agar data tersinkron.</Card>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fill,minmax(200px,1fr))]">
              {employees.map((e) => (
                <StaffButton
                  key={e.id}
                  e={e}
                  on={e.id === sel?.id}
                  hint={mode === 'demo' ? demoPinHint(e) : undefined}
                  onClick={() => {
                    setSelId(e.id)
                    setPin('')
                    setNeedShift(false)
                    setWrong(false)
                  }}
                />
              ))}
            </div>
          )}
          <Link to="/masuk" className="inline-flex min-h-11 items-center self-start text-sm font-semibold">
            Ganti akun kafe atau perangkat
          </Link>
        </section>

        <Card className="flex min-w-0 flex-[0_1_380px] flex-col gap-5 p-7">
          {!needShift ? (
            <>
              <div className="flex flex-col items-center gap-1.5 text-center">
                <span className="text-sm text-ink-muted">PIN untuk</span>
                <span className="text-[22px] font-extrabold">{sel?.name ?? '-'}</span>
              </div>
              <div className="flex justify-center gap-4" aria-label={`${pin.length} dari 4 digit terisi`} role="status">
                {[0, 1, 2, 3].map((i) => (
                  <span key={i} className={cn('size-[18px] rounded-full border-2', wrong ? 'border-danger' : 'border-brand', i < pin.length && 'bg-brand')} />
                ))}
              </div>
              <div className="grid grid-cols-3 gap-3">
                {keys.map((k) => (
                  <button
                    key={k}
                    type="button"
                    disabled={locked || checking || !sel}
                    aria-label={k === 'C' ? 'Hapus semua' : k === 'del' ? 'Hapus satu digit' : `Angka ${k}`}
                    onClick={() => (k === 'C' ? setPin('') : k === 'del' ? setPin(pin.slice(0, -1)) : press(k))}
                    className={cn(keypadKeyClass, 'h-16 text-2xl md:h-[72px]', /\d/.test(k) ? 'bg-page text-ink' : 'bg-card text-[15px] text-ink-soft')}
                  >
                    {k === 'C' ? 'Hapus' : k === 'del' ? <Icon name="backspace" size={22} /> : k}
                  </button>
                ))}
              </div>
              <p className={cn('m-0 text-center text-[13px]', wrong || locked ? 'font-semibold text-danger' : 'text-ink-muted')} role="alert">
                {locked
                  ? `Perangkat terkunci sampai ${clock(new Date(cashier.lockedUntil))}.`
                  : wrong
                    ? `PIN salah. Sisa ${5 - cashier.failedAttempts} percobaan.`
                    : 'Salah 5 kali, perangkat terkunci 5 menit.'}
              </p>
            </>
          ) : (
            <>
              <div className="flex flex-col gap-1.5">
                <span className="text-[13px] font-semibold text-brand">PIN benar</span>
                <h2 className="m-0 text-2xl font-extrabold">Halo, {sel?.name}. Buka shift?</h2>
                <p className="m-0 text-sm leading-normal text-ink-muted">Belum ada shift terbuka di perangkat ini. Hitung uang di laci, lalu isi modal awal.</p>
              </div>
              <MoneyField label="Modal kas awal" value={openingCash} onValueChange={setOpeningCash} />
              <Button size="lg" block onClick={startShift} loading={opening}>
                Buka shift dan mulai
              </Button>
              <Button
                variant="secondary"
                size="lg"
                onClick={() => {
                  cashier.lock()
                  setNeedShift(false)
                  setPin('')
                }}
              >
                Bukan saya
              </Button>
            </>
          )}
        </Card>
      </main>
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
        'flex min-h-[76px] cursor-pointer items-center gap-3.5 rounded-control border-2 px-4 py-3 text-left text-ink transition-transform select-none active:scale-[0.98]',
        on ? 'border-brand bg-brand-soft' : 'border-line bg-card active:bg-sunken',
      )}
    >
      <span className={cn('flex size-11 flex-none items-center justify-center rounded-full text-lg font-extrabold', on ? 'bg-brand text-white' : 'bg-sunken text-ink-soft')}>
        {e.name[0]}
      </span>
      <span className="flex flex-col items-start gap-0.5">
        <span className="text-base font-bold">{e.name}</span>
        <span className="text-[13px] text-ink-muted">
          {roleLabel[e.role]}
          {hint ? ` · PIN demo ${hint}` : ''}
        </span>
      </span>
    </button>
  )
}
