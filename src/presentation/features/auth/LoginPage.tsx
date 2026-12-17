import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Logo } from '../../components/brand/Logo'
import { Button, Icon, TextField } from '../../components/ui'
import { useZodForm } from '../../hooks/useZodForm'
import { useSessionStore } from '../../stores/session-store'
import { container, loadPublicConfig } from '@/di/container'
import { loginInputSchema, registerInputSchema } from '@/domain/entities/auth'
import { deviceSchema, registerDeviceInputSchema, type Device } from '@/domain/entities/device'
import { MAX_ACTIVE_DEVICES } from '@/domain/entities/employee-session'
import { isAppError } from '@/core/lib/result'
import { z } from 'zod'
import { errorMessage } from '@/core/lib/result'
import { useSyncStore } from '../../stores/sync-store'
import { enterWorkspace } from '../../stores/workspace'
import { env } from '@/core/config/env'
import { needsOnboarding, type AuthSession } from '@/domain/entities/auth'

/**
 * Simpan sesi pemilik. Bila akun kafenya berbeda dari data yang ada di perangkat
 * (tenant lain, atau pindah mode server/lokal), data kerja lama dikosongkan dulu.
 */
async function applyAuth(a: AuthSession) {
  await enterWorkspace(useSessionStore.getState().mode, a.tenant.id)
  useSessionStore.getState().setAuth(a)
}

type Step = 'login' | 'register' | 'device'

/** Langkah 1: masuk ke akun kafe (tenant). Langkah 2: daftarkan perangkat ini. */
export function LoginPage() {
  const session = useSessionStore()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const [step, setStep] = useState<Step>(session.auth && !session.device ? 'device' : 'login')
  const [busy, setBusy] = useState(false)
  const [serverError, setServerError] = useState<string | null>(null)
  /**
   * Pendaftaran akun kafe baru dibuka atau tidak (env ALLOW_REGISTER di backend). Selama belum
   * terbaca, atau server tidak terjangkau, tombol daftar disembunyikan. Backend tetap menolak.
   */
  const [allowRegister, setAllowRegister] = useState(!env.apiEnabled)
  /** Diisi saat akun sudah dipakai di 5 perangkat: pilih satu untuk dicabut. */
  const [fullDevices, setFullDevices] = useState<Device[] | null>(null)

  useEffect(() => {
    let alive = true
    loadPublicConfig()
      .then((c) => alive && setAllowRegister(c.allowRegister))
      .catch(() => alive && setAllowRegister(!env.apiEnabled))
    return () => {
      alive = false
    }
  }, [])

  const login = useZodForm(loginInputSchema, { email: '', password: '' })
  const reg = useZodForm(registerInputSchema, { cafeName: '', ownerName: '', email: '', password: '' })
  const dev = useZodForm(registerDeviceInputSchema, { name: 'Tablet depan', code: 'KSR1' })

  const afterAuth = () => {
    const next = params.get('ke')
    // Akun baru: siapkan PIN pemilik, profil outlet, dan perangkat lewat onboarding.
    if (needsOnboarding(useSessionStore.getState().auth)) return navigate('/mulai', { replace: true })
    if (useSessionStore.getState().device) navigate(next ?? '/admin', { replace: true })
    else setStep('device')
  }

  const run = async (fn: () => Promise<void>) => {
    setBusy(true)
    setServerError(null)
    try {
      await fn()
    } catch (e) {
      setServerError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  const onLogin = login.handleSubmit((data) =>
    run(async () => {
      session.setMode('api')
      await applyAuth(await container().auth.login(data))
      afterAuth()
    }),
  )
  const onRegister = reg.handleSubmit((data) =>
    run(async () => {
      session.setMode('api')
      await applyAuth(await container().auth.register(data))
      afterAuth()
    }),
  )
  const onDemo = () =>
    run(async () => {
      session.setMode('demo')
      await applyAuth(await container().auth.login({ email: 'demo@laris.id', password: 'demo-demo' }))
      afterAuth()
    })
  const onDevice = dev.handleSubmit((data) =>
    run(async () => {
      let r
      try {
        r = await container().devices.register(data)
      } catch (e) {
        if (isAppError(e) && e.code === 'DEVICE_LIMIT_REACHED') {
          const list = z.array(deviceSchema).safeParse((e.details as { devices?: unknown } | undefined)?.devices)
          setFullDevices(list.success ? list.data : await container().devices.list())
        }
        throw e
      }
      setFullDevices(null)
      session.setDevice(r.device, r.deviceToken)
      await useSyncStore.getState().syncNow({ pull: true })
      navigate('/pin', { replace: true })
    }),
  )

  return (
    <div className="grid min-h-dvh grid-cols-1 bg-page md:h-dvh md:grid-cols-12 md:overflow-hidden">
      <section className="flex min-w-0 flex-col justify-between gap-5 bg-brand-surface p-6 text-on-brand-surface md:col-span-5 lg:gap-10 lg:p-12">
        <Logo tone="dark" size={32} />
        <div className="flex max-w-[440px] flex-col gap-3 lg:gap-5">
          <h1 className="m-0 text-2xl leading-tight font-extrabold tracking-tight lg:text-[38px]">Kelola kafe Anda dengan lebih tenang.</h1>
          <p className="m-0 text-xs leading-relaxed text-on-brand-surface-muted lg:text-base">
            Catat pesanan, terima pembayaran, dan lihat perkembangan usaha Anda dari satu tempat.
          </p>
        </div>
        <ul className="m-0 flex list-none flex-col gap-2 p-0 text-xs text-on-brand-surface-muted lg:gap-3 lg:text-sm">
          {['Pesanan tercatat cepat dan rapi', 'Tetap jalan tanpa internet', 'Penjualan harian mudah dipantau'].map((t) => (
            <li key={t} className="flex items-center gap-2">
              <Icon name="check" size={16} className="text-brand-on-surface" />
              {t}
            </li>
          ))}
        </ul>
      </section>

      <section className="scroll-touch flex min-w-0 items-center justify-center p-4 md:col-span-7 md:overflow-y-auto lg:p-10">
        <div className="flex w-full max-w-[420px] flex-col gap-3.5 rounded-dialog border border-line bg-card p-5 lg:gap-5 lg:p-8">
          {step === 'login' && (
            <>
              <Header step="Langkah 1 dari 2" title="Masuk ke akun kafe" sub="Masuk untuk mengelola kafe Anda." />
              <form onSubmit={onLogin} className="flex flex-col gap-3 lg:gap-4" noValidate>
                <TextField label="Email" type="email" autoComplete="email" value={login.values.email} onChange={(e) => login.set('email', e.target.value)} error={login.errors.email} />
                <TextField
                  label="Kata sandi"
                  type="password"
                  autoComplete="current-password"
                  value={login.values.password}
                  onChange={(e) => login.set('password', e.target.value)}
                  error={login.errors.password}
                />
                {serverError && <ErrorBox text={serverError} />}
                <Button type="submit" size="lg" block loading={busy}>
                  Masuk
                </Button>
              </form>
              {env.demoEnabled && (
                <Button variant="soft" block onClick={onDemo} disabled={busy}>
                  {env.apiEnabled ? 'Coba mode demo tanpa server' : 'Coba dengan data contoh'}
                </Button>
              )}
              {!env.apiEnabled && <LocalNote />}
              {allowRegister && (
                <p className="m-0 text-center text-xs text-ink-muted lg:text-sm">
                  Belum punya akun?{' '}
                  <button type="button" className="cursor-pointer border-0 bg-transparent p-0 font-semibold text-brand underline" onClick={() => setStep('register')}>
                    Daftarkan kafe
                  </button>
                </p>
              )}
              <Consent />
            </>
          )}

          {step === 'register' && !allowRegister && (
            <>
              <Header step="Daftar" title="Pendaftaran ditutup" sub="Pendaftaran akun kafe baru sedang ditutup. Masuk dengan akun yang sudah ada." />
              <Button size="lg" block onClick={() => setStep('login')}>
                Kembali ke masuk
              </Button>
            </>
          )}

          {step === 'register' && allowRegister && (
            <>
              <Header step="Langkah 1 dari 2" title="Daftarkan kafe" sub="Buat akun pemilik untuk kafe Anda." />
              <form onSubmit={onRegister} className="flex flex-col gap-2.5 lg:gap-4" noValidate>
                <TextField label="Nama kafe" value={reg.values.cafeName} onChange={(e) => reg.set('cafeName', e.target.value)} error={reg.errors.cafeName} />
                <TextField label="Nama Anda" autoComplete="name" value={reg.values.ownerName} onChange={(e) => reg.set('ownerName', e.target.value)} error={reg.errors.ownerName} />
                <TextField label="Email" type="email" autoComplete="email" value={reg.values.email} onChange={(e) => reg.set('email', e.target.value)} error={reg.errors.email} />
                <TextField
                  label="Kata sandi"
                  type="password"
                  autoComplete="new-password"
                  hint="Minimal 8 karakter"
                  value={reg.values.password}
                  onChange={(e) => reg.set('password', e.target.value)}
                  error={reg.errors.password}
                />
                {serverError && <ErrorBox text={serverError} />}
                <Button type="submit" size="lg" block loading={busy}>
                  Daftar
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setStep('login')}>
                  Sudah punya akun? Masuk
                </Button>
              </form>
              {!env.apiEnabled && <LocalNote />}
              <Consent />
            </>
          )}

          {step === 'device' && (
            <>
              <Header step="Langkah 2 dari 2" title="Daftarkan perangkat ini" sub="Beri nama perangkat ini supaya mudah dikenali, misalnya Tablet depan." />
              <form onSubmit={onDevice} className="flex flex-col gap-3 lg:gap-4" noValidate>
                <TextField label="Akun kafe" value={session.auth?.tenant.name ?? ''} readOnly disabled />
                <div className="flex flex-wrap gap-2.5 lg:gap-3">
                  <TextField wrapperClassName="flex-[2_1_160px]" label="Nama perangkat" value={dev.values.name} onChange={(e) => dev.set('name', e.target.value)} error={dev.errors.name} />
                  <TextField
                    wrapperClassName="flex-[1_1_100px]"
                    label="Kode"
                    className="font-bold tracking-wider uppercase"
                    value={dev.values.code}
                    onChange={(e) => dev.set('code', e.target.value.toUpperCase())}
                    error={dev.errors.code}
                  />
                </div>
                <div className="flex items-start gap-2.5 rounded-control bg-brand-soft p-3 text-xs leading-normal text-brand-hover lg:p-3.5 lg:text-[13px]">
                  <Icon name="lock" size={16} className="mt-px flex-none" />
                  <span>Setelah ini, karyawan cukup masuk dengan PIN masing masing.</span>
                </div>
                {serverError && <ErrorBox text={serverError} />}
                {fullDevices && (
                  <FullDevices
                    devices={fullDevices}
                    onRevoked={(id) => {
                      setFullDevices((l) => (l ?? []).filter((d) => d.id !== id))
                      setServerError(null)
                    }}
                  />
                )}
                <Button type="submit" size="lg" block loading={busy}>
                  Daftarkan dan lanjut
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    session.signOutOwner()
                    setStep('login')
                  }}
                >
                  Kembali
                </Button>
              </form>
            </>
          )}
        </div>
      </section>
    </div>
  )
}

/** Akun sudah dipakai di 5 perangkat: cabut salah satu supaya perangkat ini bisa didaftarkan. */
function FullDevices({ devices, onRevoked }: { devices: Device[]; onRevoked: (id: string) => void }) {
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const revoke = async (d: Device) => {
    setBusyId(d.id)
    setError(null)
    try {
      await container().devices.revoke(d.id)
      onRevoked(d.id)
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusyId(null)
    }
  }
  return (
    <div className="flex flex-col gap-2 rounded-control border border-line p-3">
      <span className="text-xs font-semibold text-ink-soft lg:text-sm">
        Perangkat aktif ({devices.length}/{MAX_ACTIVE_DEVICES}). Cabut perangkat yang tidak dipakai lagi:
      </span>
      {devices.map((d) => (
        <div key={d.id} className="flex items-center justify-between gap-2">
          <span className="min-w-0 truncate text-sm">
            <b>{d.name}</b> · {d.code}
            {d.lastSyncAt ? <span className="text-ink-muted"> · sinkron {new Date(d.lastSyncAt).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' })}</span> : null}
          </span>
          <Button size="sm" variant="soft" loading={busyId === d.id} disabled={!!busyId} onClick={() => void revoke(d)}>
            Cabut
          </Button>
        </div>
      ))}
      {devices.length < MAX_ACTIVE_DEVICES && <span className="text-xs text-success">Slot tersedia. Tekan "Daftarkan dan lanjut".</span>}
      {error && <span className="text-xs font-semibold text-danger">{error}</span>}
    </div>
  )
}

function Header({ step, title, sub }: { step: string; title: string; sub: string }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-[13px] font-semibold text-brand">{step}</span>
      <h2 className="m-0 text-[26px] font-extrabold tracking-tight">{title}</h2>
      <p className="m-0 text-sm leading-normal text-ink-muted">{sub}</p>
    </div>
  )
}

export function ErrorBox({ text }: { text: string }) {
  return (
    <div role="alert" className="rounded-control bg-danger-soft px-3.5 py-3 text-sm font-semibold text-danger">
      {text}
    </div>
  )
}

function LocalNote() {
  return (
    <div className="flex items-start gap-3 rounded-control bg-brand-soft p-3.5 text-[13px] leading-normal text-brand-hover">
      <Icon name="lock" className="mt-px" />
      <span>Versi ini menyimpan semua data di perangkat ini saja. Akun dan transaksi tidak terbawa ke perangkat lain.</span>
    </div>
  )
}

function Consent() {
  return (
    <p className="m-0 text-center text-xs leading-normal text-ink-muted">
      Dengan masuk, Anda menyetujui <Link to="/legal/syarat">Syarat dan Ketentuan</Link> serta <Link to="/legal/privasi">Kebijakan Privasi</Link>.
    </p>
  )
}
