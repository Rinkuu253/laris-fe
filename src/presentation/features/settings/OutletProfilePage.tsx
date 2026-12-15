import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Button, Card, CardTitle, Icon, TextAreaField, TextField } from '../../components/ui'
import { ReceiptPreview } from '../receipt/ReceiptPreview'
import { ErrorBox } from '../auth/LoginPage'
import { PageHeader } from './shared'
import { useSessionStore } from '../../stores/session-store'
import { container } from '@/di/container'
import { defaultOutletProfile, outletProfileSchema, type OutletProfile } from '@/domain/entities/outlet-profile'
import { receiptHeader } from '@/domain/usecases/build-receipt'
import { errorMessage } from '@/core/lib/result'
import { useT, useTErr } from '../../i18n/useT'

/** Profil outlet: identitas yang tercetak di struk. Nama outlet sekaligus nama akun kafe. */
export function OutletProfilePage() {
  const t = useT()
  const te = useTErr()
  const [p, setP] = useState<OutletProfile>(defaultOutletProfile())
  const [loaded, setLoaded] = useState(false)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    container()
      .admin.outletProfile()
      .then(setP)
      .catch(async () => setP(await container().catalog.outletProfile()))
      .finally(() => setLoaded(true))
  }, [])

  const set = <K extends keyof OutletProfile>(k: K, v: OutletProfile[K]) => setP((x) => ({ ...x, [k]: v }))
  const preview = useMemo(() => receiptHeader(p.name.trim() ? p : { ...p, name: t('out.name') }, ''), [p, t])

  /** Simpan ke server, salin ke perangkat ini, dan samakan nama kafe di sesi. */
  const persist = async (next: OutletProfile) => {
    const saved = await container().admin.saveOutletProfile(next)
    await container().catalog.saveOutletProfile(saved)
    const s = useSessionStore.getState()
    if (s.auth) s.setAuth({ ...s.auth, tenant: { ...s.auth.tenant, name: saved.name } })
    setP(saved)
    return saved
  }

  const save = async () => {
    const r = outletProfileSchema.safeParse(p)
    if (!r.success) {
      setErrors(Object.fromEntries(r.error.issues.map((i) => [String(i.path[0]), i.message])))
      return
    }
    setErrors({})
    setSaving(true)
    setMsg(null)
    try {
      await persist(r.data)
      setMsg({ ok: true, text: t('out.saved') })
    } catch (e) {
      setMsg({ ok: false, text: errorMessage(e) })
    } finally {
      setSaving(false)
    }
  }

  const upload = async (file: File | undefined) => {
    if (!file) return
    setUploading(true)
    setMsg(null)
    try {
      const logoUrl = await container().admin.uploadLogo(file)
      setP((x) => ({ ...x, logoUrl }))
      await container().catalog.saveOutletProfile({ ...p, logoUrl })
      setMsg({ ok: true, text: t('out.logoUploaded') })
    } catch (e) {
      setMsg({ ok: false, text: errorMessage(e) })
    } finally {
      setUploading(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  const removeLogo = async () => {
    setMsg(null)
    try {
      await persist({ ...p, logoUrl: null })
    } catch (e) {
      setMsg({ ok: false, text: errorMessage(e) })
    }
  }

  return (
    <div className="mx-auto flex max-w-[1160px] flex-col gap-3.5 lg:gap-5">
      <PageHeader
        title={t('out.title')}
        sub={t('out.sub')}
        action={
          <Button size="lg" onClick={save} loading={saving} disabled={!loaded}>
            {t('out.save')}
          </Button>
        }
      />
      {msg && (msg.ok ? <div role="status" className="rounded-control bg-success-soft px-3.5 py-3 text-sm font-semibold text-success">{msg.text}</div> : <ErrorBox text={te(msg.text)!} />)}

      <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-12">
        <div className="flex min-w-0 flex-col gap-3.5 md:col-span-7 lg:gap-4">
          <Card className="flex flex-col gap-3.5 p-4 lg:p-5">
            <CardTitle className="text-sm lg:text-base">{t('out.identity')}</CardTitle>
            <TextField label={t('out.name')} value={p.name} onChange={(e) => set('name', e.target.value)} error={te(errors.name)} maxLength={32} />
            <TextAreaField label={t('out.address')} value={p.address} onChange={(e) => set('address', e.target.value)} error={te(errors.address)} maxLength={96} rows={2} />
            <TextField label={t('out.npwp')} value={p.npwp} onChange={(e) => set('npwp', e.target.value)} error={te(errors.npwp)} maxLength={32} inputMode="numeric" />
          </Card>
          <Card className="flex flex-col gap-3.5 p-4 lg:p-5">
            <CardTitle className="text-sm lg:text-base">{t('out.contact')}</CardTitle>
            <div className="grid gap-3.5 sm:grid-cols-2">
              <TextField label={t('out.phone')} value={p.phone} onChange={(e) => set('phone', e.target.value)} error={te(errors.phone)} maxLength={30} inputMode="tel" autoComplete="tel" />
              <TextField label={t('out.social')} placeholder={t('out.socialPlaceholder')} value={p.social} onChange={(e) => set('social', e.target.value)} error={te(errors.social)} maxLength={64} />
            </div>
            <TextField label={t('out.email')} value={p.email} onChange={(e) => set('email', e.target.value)} error={te(errors.email)} maxLength={100} type="email" inputMode="email" autoComplete="email" />
          </Card>
          <Card className="flex flex-col gap-3.5 p-4 lg:p-5">
            <CardTitle className="text-sm lg:text-base">{t('out.logo')}</CardTitle>
            <div className="flex flex-wrap items-center gap-4">
              <div className="flex size-20 flex-none items-center justify-center overflow-hidden rounded-control border border-line bg-page lg:size-24">
                {p.logoUrl ? <img src={p.logoUrl} alt={t('out.logo')} className="size-full object-contain" /> : <span className="px-2 text-center text-xs text-ink-muted">{t('out.noLogo')}</span>}
              </div>
              <div className="flex flex-col gap-2">
                <div className="flex flex-wrap gap-2">
                  <Button variant="secondary" size="sm" onClick={() => fileRef.current?.click()} loading={uploading} disabled={!loaded}>
                    <Icon name="plus" size={15} /> {p.logoUrl ? t('out.logoChange') : t('out.logoUpload')}
                  </Button>
                  {p.logoUrl && (
                    <Button variant="ghost" size="sm" onClick={removeLogo}>
                      {t('out.logoRemove')}
                    </Button>
                  )}
                </div>
                <span className="text-xs text-ink-muted">{t('out.logoHint')}</span>
              </div>
              <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => void upload(e.target.files?.[0])} />
            </div>
          </Card>
        </div>
        <Card className="flex flex-col items-center gap-2.5 p-4 md:sticky md:top-[68px] md:col-span-5 lg:top-6 lg:p-5">
          <ReceiptPreview lines={preview} label={t('out.preview')} />
          <p className="m-0 max-w-[260px] text-center text-[12px] text-ink-muted">
            {t('out.receiptNote')}{' '}
            <Link to="/admin/struk" className="font-semibold text-brand">
              {t('nav.receipt')}
            </Link>
          </p>
        </Card>
      </div>
    </div>
  )
}
