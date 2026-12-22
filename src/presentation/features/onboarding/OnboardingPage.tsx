import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { Logo } from '../../components/brand/Logo'
import { Button, Icon, InsetCard, MoneyField, Segmented, Switch, TextAreaField, TextField } from '../../components/ui'
import { ErrorBox } from '../auth/LoginPage'
import { ReceiptPreview } from '../receipt/ReceiptPreview'
import { receiptHeader } from '@/domain/receipt'
import { useZodForm } from '../../hooks/useZodForm'
import { useSessionStore } from '../../stores/session-store'
import { useSyncStore } from '../../stores/sync-store'
import { usePrefsStore } from '../../stores/prefs-store'
import { useT, useTErr } from '../../i18n/useT'
import type { MessageKey } from '../../i18n/messages'
import { container } from '@/di/container'
import { cn } from '@/core/lib/cn'
import { errorMessage } from '@/core/lib/result'
import { formatRupiah } from '@/core/lib/money'
import { ownerSetupSchema, employeeInputSchema, type Employee } from '@/domain/entities/employee'
import { registerDeviceInputSchema } from '@/domain/entities/device'
import { defaultOutletProfile, normalizeOutletProfile, outletProfileSchema, type OutletProfile } from '@/domain/entities/outlet-profile'
import { defaultPaymentSettings, type PaymentSettings } from '@/domain/entities/payment-settings'
import type { Category, MenuItem } from '@/domain/entities/menu'
import type { OnboardingStatus } from '@/domain/entities/auth'

type StepId = 'owner' | 'outlet' | 'device' | 'extras'
const STEPS: Array<{ id: StepId; title: MessageKey; hint: MessageKey }> = [
  { id: 'owner', title: 'ob.step.owner', hint: 'ob.step.ownerHint' },
  { id: 'outlet', title: 'ob.step.outlet', hint: 'ob.step.outletHint' },
  { id: 'device', title: 'ob.step.device', hint: 'ob.step.deviceHint' },
  { id: 'extras', title: 'ob.step.extras', hint: 'ob.step.extrasHint' },
]

/**
 * Onboarding pemilik setelah daftar akun kafe baru:
 * 1. nama dan PIN pemilik (wajib, supaya pemilik bisa masuk kasir),
 * 2. profil outlet, 3. perangkat ini, 4. opsional: menu, karyawan, metode bayar.
 * Selesai = POST /onboarding/complete, lalu ke layar PIN.
 */
export function OnboardingPage() {
  const t = useT()
  const auth = useSessionStore((s) => s.auth)
  const [status, setStatus] = useState<OnboardingStatus | null>(null)
  const [step, setStep] = useState(0)
  const [loadError, setLoadError] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    container()
      .auth.onboardingStatus()
      .then((s) => {
        if (!alive) return
        setStatus(s)
        // Lanjutkan dari langkah wajib pertama yang belum dikerjakan.
        const hasDevice = !!useSessionStore.getState().device
        setStep(!s.progress.ownerPin ? 0 : !s.progress.outletProfile ? 1 : !hasDevice ? 2 : 3)
      })
      .catch((e) => alive && setLoadError(errorMessage(e)))
    return () => {
      alive = false
    }
  }, [])

  const next = () => setStep((s) => Math.min(s + 1, STEPS.length - 1))
  const back = () => setStep((s) => Math.max(s - 1, 0))
  const current = STEPS[step]!

  return (
    <div className="flex min-h-dvh flex-col bg-page lg:h-dvh lg:flex-row lg:overflow-hidden">
      <aside className="flex min-w-0 flex-none flex-col gap-5 bg-brand-surface p-5 text-on-brand-surface md:p-8 lg:w-[320px] lg:justify-between xl:w-[360px] xl:p-10">
        <div className="flex items-center justify-between gap-3">
          <Logo tone="dark" size={28} />
          <LangSwitch />
        </div>
        <div className="flex flex-col gap-2 lg:gap-3">
          <h1 className="m-0 text-xl leading-tight font-extrabold tracking-tight lg:text-[28px]">{t('ob.hello', { name: auth?.owner.name ?? '' })}</h1>
          <p className="m-0 text-xs leading-relaxed text-on-brand-surface-muted lg:text-sm">{t('ob.intro', { cafe: auth?.tenant.name ?? '' })}</p>
        </div>
        <ol className="m-0 hidden list-none flex-col gap-1 p-0 lg:flex">
          {STEPS.map((s, i) => {
            const done = i < step
            const on = i === step
            return (
              <li key={s.id}>
                <button
                  type="button"
                  disabled={i > step}
                  onClick={() => setStep(i)}
                  className={cn(
                    'flex w-full items-start gap-3 rounded-control border-0 bg-transparent p-3 text-left text-on-brand-surface',
                    on && 'bg-white/10',
                    i < step && 'cursor-pointer active:bg-white/15',
                    i > step && 'cursor-default',
                  )}
                >
                  <span
                    className={cn(
                      'grid size-8 flex-none place-items-center rounded-full text-sm font-extrabold',
                      done ? 'bg-brand text-white' : on ? 'bg-white text-brand' : 'border border-white/30 text-on-brand-surface-muted',
                    )}
                  >
                    {done ? <Icon name="check" size={16} /> : i + 1}
                  </span>
                  <span className="flex flex-col gap-0.5">
                    <span className={cn('text-[15px] font-bold', !on && !done && 'text-on-brand-surface-muted')}>{t(s.title)}</span>
                    <span className="text-[13px] text-on-brand-surface-muted">{t(s.hint)}</span>
                  </span>
                </button>
              </li>
            )
          })}
        </ol>
        <div className="flex gap-1.5 lg:hidden" aria-hidden="true">
          {STEPS.map((s, i) => (
            <span key={s.id} className={cn('h-1.5 flex-1 rounded-full', i <= step ? 'bg-white' : 'bg-white/25')} />
          ))}
        </div>
      </aside>

      <main className="scroll-touch min-w-0 flex-1 lg:overflow-y-auto">
        <div className="mx-auto flex w-full max-w-[1120px] flex-col gap-5 p-4 md:p-8 lg:gap-7 xl:p-12">
          <header className="flex flex-col gap-1.5">
            <span className="text-[13px] font-semibold text-brand lg:text-sm">{t('ob.stepOf', { n: step + 1, total: STEPS.length })}</span>
            <h2 className="m-0 text-[24px] font-extrabold tracking-tight lg:text-[32px]">{t(`${current.title}.title` as MessageKey)}</h2>
            <p className="m-0 max-w-[680px] text-sm leading-normal text-ink-muted lg:text-base">{t(`${current.title}.sub` as MessageKey)}</p>
          </header>
          {loadError ? (
            <ErrorBox text={loadError} />
          ) : !status ? (
            <div className="flex h-40 items-center justify-center">
              <span className="size-6 animate-spin rounded-full border-2 border-brand border-t-transparent" aria-label={t('ob.loading')} />
            </div>
          ) : current.id === 'owner' ? (
            <OwnerStep
              status={status}
              onDone={(e) => {
                setStatus({
                  ...status,
                  ownerEmployee: { id: e.id, name: e.name },
                  progress: { ...status.progress, ownerPin: true },
                })
                next()
              }}
            />
          ) : current.id === 'outlet' ? (
            <OutletStep onBack={back} onDone={next} />
          ) : current.id === 'device' ? (
            <DeviceStep onBack={back} onDone={next} />
          ) : (
            <ExtrasStep onBack={back} />
          )}
        </div>
      </main>
    </div>
  )
}

/** Tata letak langkah untuk layar lebar: formulir di kiri, penjelasan atau pratinjau di kanan. */
function StepLayout({ children, side }: { children: ReactNode; side: ReactNode }) {
  return (
    <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_340px] xl:gap-6 2xl:grid-cols-[minmax(0,1fr)_400px]">
      <div className="rounded-card border border-line bg-card p-5 lg:p-8">{children}</div>
      <aside className="flex flex-col gap-4 rounded-card border border-line bg-card p-5 lg:p-6">{side}</aside>
    </div>
  )
}

function Tips({ title, items }: { title: string; items: Array<{ icon: Parameters<typeof Icon>[0]['name']; text: string }> }) {
  return (
    <>
      <h3 className="m-0 text-base font-extrabold">{title}</h3>
      <ul className="m-0 flex list-none flex-col gap-3 p-0">
        {items.map((it) => (
          <li key={it.text} className="flex items-start gap-3 text-sm leading-normal text-ink-soft">
            <span className="grid size-8 flex-none place-items-center rounded-control bg-brand-soft text-brand">
              <Icon name={it.icon} size={16} />
            </span>
            <span className="pt-1">{it.text}</span>
          </li>
        ))}
      </ul>
    </>
  )
}

function LangSwitch() {
  const lang = usePrefsStore((s) => s.lang)
  const setLang = usePrefsStore((s) => s.setLang)
  return (
    <div className="flex rounded-control bg-white/10 p-1" role="radiogroup" aria-label="Bahasa / Language">
      {(['id', 'en'] as const).map((l) => (
        <button
          key={l}
          type="button"
          role="radio"
          aria-checked={lang === l}
          onClick={() => setLang(l)}
          className={cn(
            'h-9 min-w-11 cursor-pointer rounded-[8px] border-0 px-2 text-xs font-bold uppercase',
            lang === l ? 'bg-white text-brand' : 'bg-transparent text-on-brand-surface active:bg-white/20',
          )}
        >
          {l}
        </button>
      ))}
    </div>
  )
}

function Actions({ onBack, children }: { onBack?: () => void; children: ReactNode }) {
  const t = useT()
  return (
    <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:items-center sm:justify-between [&_button]:whitespace-nowrap">
      {onBack ? (
        <Button variant="ghost" onClick={onBack}>
          <Icon name="back" size={16} />
          {t('ob.back')}
        </Button>
      ) : (
        <span />
      )}
      <div className="flex flex-col-reverse gap-2 sm:flex-row">{children}</div>
    </div>
  )
}

const pinProps = {
  type: 'password',
  inputMode: 'numeric',
  autoComplete: 'off',
  maxLength: 6,
  className: 'tracking-[0.4em]',
} as const

/** Langkah 1: nama dan PIN pemilik. PIN dipakai pemilik untuk masuk kasir dan dashboard. */
function OwnerStep({ status, onDone }: { status: OnboardingStatus; onDone: (e: Employee) => void }) {
  const t = useT()
  const te = useTErr()
  const auth = useSessionStore((s) => s.auth)
  const exists = !!status.ownerEmployee
  const form = useZodForm(ownerSetupSchema, {
    name: status.ownerEmployee?.name ?? auth?.owner.name ?? '',
    pin: '',
    pinConfirm: '',
  })
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  const submit = form.handleSubmit(async (d) => {
    setBusy(true)
    setErr(null)
    try {
      onDone(await container().auth.setOwnerPin({ name: d.name, pin: d.pin }))
    } catch (e) {
      setErr(errorMessage(e))
    } finally {
      setBusy(false)
    }
  })
  const digits = (v: string) => v.replace(/\D/g, '').slice(0, 6)

  return (
    <StepLayout
      side={
        <Tips
          title={t('ob.owner.tipsTitle')}
          items={[
            { icon: 'lock', text: t('ob.owner.tip1') },
            { icon: 'users', text: t('ob.owner.tip2') },
            { icon: 'info', text: t('ob.owner.tip3') },
          ]}
        />
      }
    >
      <form onSubmit={submit} className="flex flex-col gap-4 lg:gap-5" noValidate>
        <TextField
          label={t('ob.owner.name')}
          autoComplete="name"
          value={form.values.name}
          onChange={(e) => form.set('name', e.target.value)}
          error={te(form.errors.name)}
        />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <TextField
            label={t('ob.owner.pin')}
            {...pinProps}
            value={form.values.pin}
            onChange={(e) => form.set('pin', digits(e.target.value))}
            error={te(form.errors.pin)}
            hint={t('ob.owner.pinHint')}
          />
          <TextField
            label={t('ob.owner.pinConfirm')}
            {...pinProps}
            value={form.values.pinConfirm}
            onChange={(e) => form.set('pinConfirm', digits(e.target.value))}
            error={te(form.errors.pinConfirm)}
          />
        </div>
        <div className="flex items-start gap-2.5 rounded-control bg-brand-soft p-3 text-xs leading-normal text-brand-hover lg:text-[13px]">
          <Icon name="lock" size={16} className="mt-px flex-none" />
          <span>{exists ? t('ob.owner.exists') : t('ob.owner.note')}</span>
        </div>
        {err && <ErrorBox text={te(err) ?? err} />}
        <Actions>
          {exists && (
            <Button
              variant="secondary"
              size="lg"
              onClick={() =>
                onDone({
                  ...status.ownerEmployee!,
                  role: 'pemilik',
                  active: true,
                  pinHash: '',
                  pinSalt: '',
                })
              }
            >
              {t('ob.keepPin')}
            </Button>
          )}
          <Button type="submit" size="lg" loading={busy}>
            {t('ob.saveNext')}
          </Button>
        </Actions>
      </form>
    </StepLayout>
  )
}

/** Langkah 2: profil outlet (nama, alamat, telepon, media sosial) yang tercetak di struk. */
function OutletStep({ onBack, onDone }: { onBack: () => void; onDone: () => void }) {
  const t = useT()
  const te = useTErr()
  const [p, setP] = useState<OutletProfile>(() => defaultOutletProfile(useSessionStore.getState().auth?.tenant.name))
  const touched = useRef(false)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  useEffect(() => {
    // Jangan menimpa isian yang sudah diketik sebelum profil dari server tiba.
    container()
      .admin.outletProfile()
      .then((x) => !touched.current && setP(x))
      .catch(() => undefined)
  }, [])
  const set = <K extends keyof OutletProfile>(k: K, v: OutletProfile[K]) => {
    touched.current = true
    setP((x) => ({ ...x, [k]: v }))
  }
  const preview = useMemo(() => receiptHeader(p.name.trim() ? p : { ...p, name: t('ob.outlet.name') }, ''), [p, t])

  const save = async (e: FormEvent) => {
    e.preventDefault()
    const r = outletProfileSchema.safeParse(p)
    if (!r.success) {
      setErrors(Object.fromEntries(r.error.issues.map((i) => [String(i.path[0]), i.message])))
      return
    }
    setErrors({})
    setBusy(true)
    setErr(null)
    try {
      const saved = await container().admin.saveOutletProfile(normalizeOutletProfile(r.data))
      await container().catalog.saveOutletProfile(saved)
      const s = useSessionStore.getState()
      if (s.auth)
        s.setAuth({
          ...s.auth,
          tenant: { ...s.auth.tenant, name: saved.name },
        })
      onDone()
    } catch (x) {
      setErr(errorMessage(x))
    } finally {
      setBusy(false)
    }
  }

  return (
    <StepLayout side={<ReceiptPreview lines={preview} label={t('ob.outlet.preview')} className="py-2" />}>
      <form onSubmit={save} className="flex flex-col gap-4 lg:gap-5" noValidate>
        <TextField label={t('ob.outlet.name')} value={p.name} onChange={(e) => set('name', e.target.value)} error={te(errors.name)} maxLength={32} />
        <TextAreaField
          label={t('ob.outlet.address')}
          rows={2}
          value={p.address}
          onChange={(e) => set('address', e.target.value)}
          error={te(errors.address)}
          maxLength={96}
        />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <TextField
            label={t('ob.outlet.phone')}
            type="tel"
            inputMode="tel"
            value={p.phone}
            onChange={(e) => set('phone', e.target.value)}
            error={te(errors.phone)}
          />
          <TextField
            label={t('ob.outlet.social')}
            placeholder="@kafesaya"
            value={p.social}
            onChange={(e) => set('social', e.target.value)}
            error={te(errors.social)}
          />
        </div>
        <p className="m-0 text-xs text-ink-muted lg:text-[13px]">{t('ob.outlet.more')}</p>
        {err && <ErrorBox text={err} />}
        <Actions onBack={onBack}>
          <Button variant="secondary" size="lg" onClick={onDone}>
            {t('ob.later')}
          </Button>
          <Button type="submit" size="lg" loading={busy}>
            {t('ob.saveNext')}
          </Button>
        </Actions>
      </form>
    </StepLayout>
  )
}

/** Langkah 3: daftarkan perangkat ini sebagai kasir (bila belum). */
function DeviceStep({ onBack, onDone }: { onBack: () => void; onDone: () => void }) {
  const t = useT()
  const te = useTErr()
  const device = useSessionStore((s) => s.device)
  const dev = useZodForm(registerDeviceInputSchema, {
    name: 'Tablet depan',
    code: 'KSR1',
  })
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  const submit = dev.handleSubmit(async (d) => {
    setBusy(true)
    setErr(null)
    try {
      const r = await container().devices.register(d)
      useSessionStore.getState().setDevice(r.device, r.deviceToken)
      onDone()
    } catch (x) {
      setErr(errorMessage(x))
    } finally {
      setBusy(false)
    }
  })

  const side = (
    <Tips
      title={t('ob.device.tipsTitle')}
      items={[
        { icon: 'tablet', text: t('ob.device.tip1') },
        { icon: 'receipt', text: t('ob.device.codeHint') },
        { icon: 'cloud', text: t('ob.device.tip2') },
      ]}
    />
  )

  if (device) {
    return (
      <StepLayout side={side}>
        <div className="flex flex-col gap-4">
          <InsetCard className="flex items-center gap-3">
            <span className="grid size-10 flex-none place-items-center rounded-control bg-brand-soft text-brand">
              <Icon name="tablet" />
            </span>
            <span className="flex min-w-0 flex-col">
              <span className="font-bold">{device.name}</span>
              <span className="text-sm text-ink-muted">{t('ob.device.registered', { code: device.code })}</span>
            </span>
          </InsetCard>
          <Actions onBack={onBack}>
            <Button size="lg" onClick={onDone}>
              {t('ob.next')}
            </Button>
          </Actions>
        </div>
      </StepLayout>
    )
  }

  return (
    <StepLayout side={side}>
      <form onSubmit={submit} className="flex flex-col gap-4 lg:gap-5" noValidate>
        <div className="flex flex-wrap gap-3">
          <TextField
            wrapperClassName="flex-[2_1_180px]"
            label={t('ob.device.name')}
            value={dev.values.name}
            onChange={(e) => dev.set('name', e.target.value)}
            error={te(dev.errors.name)}
          />
          <TextField
            wrapperClassName="flex-[1_1_110px]"
            label={t('ob.device.code')}
            className="font-bold tracking-wider uppercase"
            value={dev.values.code}
            onChange={(e) => dev.set('code', e.target.value.toUpperCase())}
            error={te(dev.errors.code)}
          />
        </div>
        {err && <ErrorBox text={err} />}
        <Actions onBack={onBack}>
          <Button type="submit" size="lg" loading={busy}>
            {t('ob.device.register')}
          </Button>
        </Actions>
      </form>
    </StepLayout>
  )
}

/** Langkah 4 (opsional): menu pertama, karyawan, metode bayar. Lalu selesai dan buka kasir. */
function ExtrasStep({ onBack }: { onBack: () => void }) {
  const t = useT()
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  const finish = async () => {
    setBusy(true)
    setErr(null)
    try {
      const r = await container().auth.completeOnboarding()
      useSessionStore.getState().setOnboarded(r.onboardedAt)
      if (useSessionStore.getState().device) await useSyncStore.getState().syncNow({ pull: true })
      navigate(useSessionStore.getState().device ? '/pin' : '/masuk', {
        replace: true,
      })
    } catch (x) {
      setErr(errorMessage(x))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-2">
        <MenuSection />
        <div className="flex flex-col gap-5">
          <StaffSection />
          <PaymentSection />
        </div>
      </div>
      {err && <ErrorBox text={err} />}
      <div className="sticky bottom-0 z-10 rounded-card border border-line bg-card px-5 py-4 shadow-[0_-4px_16px_rgba(23,20,43,0.06)]">
        <Actions onBack={onBack}>
          <Button size="lg" loading={busy} onClick={finish}>
            {t('ob.finish')}
            <Icon name="check" size={18} />
          </Button>
        </Actions>
      </div>
    </div>
  )
}

function Section({
  icon,
  title,
  sub,
  count,
  children,
}: {
  icon: Parameters<typeof Icon>[0]['name']
  title: string
  sub: string
  count?: number
  children: ReactNode
}) {
  return (
    <section className="flex flex-col rounded-card border border-line bg-card">
      <header className="flex items-center gap-3 p-5 pb-4">
        <span className="grid size-10 flex-none place-items-center rounded-control bg-brand-soft text-brand">
          <Icon name={icon} />
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="font-bold text-ink">{title}</span>
          <span className="text-[13px] text-ink-muted">{sub}</span>
        </span>
        {count ? <span className="rounded-full bg-success-soft px-2.5 py-1 text-xs font-bold text-success">{count}</span> : null}
      </header>
      <div className="flex flex-col gap-3 border-t border-line p-5">{children}</div>
    </section>
  )
}

function MenuSection() {
  const t = useT()
  const te = useTErr()
  const [cats, setCats] = useState<Category[]>([])
  const [items, setItems] = useState<MenuItem[]>([])
  const [category, setCategory] = useState('')
  const [name, setName] = useState('')
  const [price, setPrice] = useState(0)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  useEffect(() => {
    const a = container().admin
    Promise.all([a.categories(), a.menuItems()])
      .then(([c, m]) => {
        setCats(c.filter((x) => !x.deleted))
        setItems(m.filter((x) => !x.deleted))
      })
      .catch(() => undefined)
  }, [])

  const add = async (e: FormEvent) => {
    e.preventDefault()
    const catName = category.trim() || t('ob.menu.defaultCat')
    if (!name.trim()) return setErr(t('ob.menu.nameRequired'))
    if (price < 1) return setErr(t('ob.menu.priceRequired'))
    setBusy(true)
    setErr(null)
    try {
      const a = container().admin
      let cat = cats.find((c) => c.name.trim().toLowerCase() === catName.toLowerCase())
      if (!cat) {
        cat = await a.createCategory({ name: catName, sort: cats.length + 1 })
        setCats((c) => [...c, cat!])
      }
      const item = await a.createMenuItem({
        categoryId: cat.id,
        name: name.trim(),
        price,
        onlinePrice: null,
        available: true,
        addons: [],
        addonIds: [],
        addonGroupIds: [],
      })
      setItems((xs) => [...xs, item])
      setName('')
      setPrice(0)
    } catch (x) {
      setErr(errorMessage(x))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Section icon="menu" title={t('ob.menu.title')} sub={t('ob.menu.sub')} count={items.length}>
      {items.length > 0 && (
        <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
          {items.map((m) => (
            <li key={m.id} className="flex items-center justify-between gap-3 rounded-control bg-page px-3 py-2 text-sm">
              <span className="min-w-0 truncate font-semibold">
                {m.name} <span className="font-normal text-ink-muted">· {cats.find((c) => c.id === m.categoryId)?.name}</span>
              </span>
              <span className="font-bold tabular-nums">{formatRupiah(m.price)}</span>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={add} className="flex flex-col gap-3" noValidate>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <TextField
            label={t('ob.menu.category')}
            placeholder={t('ob.menu.categoryPh')}
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            list="ob-cats"
            maxLength={30}
          />
          <datalist id="ob-cats">
            {cats.map((c) => (
              <option key={c.id} value={c.name} />
            ))}
          </datalist>
          <TextField label={t('ob.menu.name')} placeholder={t('ob.menu.namePh')} value={name} onChange={(e) => setName(e.target.value)} maxLength={40} />
        </div>
        <MoneyField label={t('ob.menu.price')} value={price} onValueChange={setPrice} />
        {err && <ErrorBox text={te(err) ?? err} />}
        <Button type="submit" variant="secondary" loading={busy}>
          <Icon name="plus" size={16} />
          {t('ob.menu.add')}
        </Button>
      </form>
      <p className="m-0 text-xs text-ink-muted">{t('ob.menu.more')}</p>
    </Section>
  )
}

function StaffSection() {
  const t = useT()
  const te = useTErr()
  const [list, setList] = useState<Employee[]>([])
  const form = useZodForm(employeeInputSchema, {
    name: '',
    role: 'kasir',
    pin: '',
  })
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  useEffect(() => {
    container()
      .admin.employees()
      .then((xs) => setList(xs.filter((e) => e.role !== 'pemilik' && e.active)))
      .catch(() => undefined)
  }, [])

  const submit = form.handleSubmit(async (d) => {
    setBusy(true)
    setErr(null)
    try {
      const e = await container().admin.createEmployee(d)
      setList((xs) => [...xs, e])
      form.setValues({ name: '', role: d.role, pin: '' })
    } catch (x) {
      setErr(errorMessage(x))
    } finally {
      setBusy(false)
    }
  })

  return (
    <Section icon="users" title={t('ob.staff.title')} sub={t('ob.staff.sub')} count={list.length}>
      {list.length > 0 && (
        <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
          {list.map((e) => (
            <li key={e.id} className="flex items-center justify-between gap-3 rounded-control bg-page px-3 py-2 text-sm">
              <span className="font-semibold">{e.name}</span>
              <span className="text-ink-muted">{t(`role.${e.role}` as MessageKey)}</span>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={submit} className="flex flex-col gap-3" noValidate>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <TextField label={t('ob.staff.name')} value={form.values.name} onChange={(e) => form.set('name', e.target.value)} error={te(form.errors.name)} />
          <TextField
            label={t('ob.staff.pin')}
            {...pinProps}
            value={form.values.pin}
            onChange={(e) => form.set('pin', e.target.value.replace(/\D/g, '').slice(0, 6))}
            error={te(form.errors.pin)}
          />
        </div>
        <Segmented
          label={t('ob.staff.role')}
          block
          size="sm"
          value={form.values.role}
          onChange={(v) => form.set('role', v)}
          options={[
            { value: 'kasir', label: t('role.kasir') },
            { value: 'supervisor', label: t('role.supervisor') },
          ]}
        />
        {err && <ErrorBox text={te(err) ?? err} />}
        <Button type="submit" variant="secondary" loading={busy}>
          <Icon name="plus" size={16} />
          {t('ob.staff.add')}
        </Button>
      </form>
    </Section>
  )
}

function PaymentSection() {
  const t = useT()
  const [s, setS] = useState<PaymentSettings>(defaultPaymentSettings)
  const [err, setErr] = useState<string | null>(null)

  useEffect(() => {
    container()
      .admin.paymentSettings()
      .then(setS)
      .catch(() => undefined)
  }, [])

  const toggle = async (patch: Partial<PaymentSettings>) => {
    const prev = s
    const next = { ...s, ...patch }
    setS(next)
    setErr(null)
    try {
      setS(await container().admin.savePaymentSettings(next))
    } catch (x) {
      setS(prev)
      setErr(errorMessage(x))
    }
  }

  return (
    <Section icon="card" title={t('ob.pay.title')} sub={t('ob.pay.sub')}>
      <p className="m-0 rounded-control bg-page px-3 py-2.5 text-[13px] text-ink-soft">{t('ob.pay.cashHint')}</p>
      <Switch checked={s.qrisOn} label={t('pay.qris')} hint={t('ob.pay.qrisHint')} onChange={(v) => toggle({ qrisOn: v })} />
      <Switch checked={s.edcOn} label={t('pay.edc')} hint={t('ob.pay.edcHint')} onChange={(v) => toggle({ edcOn: v })} />
      <Switch checked={s.ojolOn} label={t('pay.ojol')} hint={t('ob.pay.ojolHint')} onChange={(v) => toggle({ ojolOn: v })} />
      {err && <ErrorBox text={err} />}
      <p className="m-0 text-xs text-ink-muted">{t('ob.pay.more')}</p>
    </Section>
  )
}
