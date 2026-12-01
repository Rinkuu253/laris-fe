import { useEffect, useState } from 'react'
import { Badge, Button, Card, CardTitle, Icon, InsetCard, Switch, TextField } from '../../components/ui'
import { ErrorBox } from '../auth/LoginPage'
import { PageHeader } from './shared'
import { useSyncStore } from '../../stores/sync-store'
import { container } from '@/di/container'
import { channelLabel, channelSchema } from '@/domain/entities/order'
import { activeChannels, defaultPaymentSettings, normalizePaymentSettings, paymentSettingsSchema, type PaymentSettings } from '@/domain/entities/payment-settings'
import { errorMessage } from '@/core/lib/result'
import { useT, useTErr } from '../../i18n/useT'

/** Metode bayar, bank EDC, dan kanal ojol yang tampil di kasir. Tunai selalu aktif. */
export function PaymentSettingsPage() {
  const t = useT()
  const te = useTErr()
  const [s, setS] = useState<PaymentSettings>(defaultPaymentSettings)
  const [bank, setBank] = useState('')
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)

  useEffect(() => {
    container()
      .admin.paymentSettings()
      .then(setS)
      .catch(async (e) => {
        setMsg({ ok: false, text: errorMessage(e) })
        setS(await container().catalog.paymentSettings())
      })
  }, [])

  const set = <K extends keyof PaymentSettings>(k: K, v: PaymentSettings[K]) => {
    setS((x) => ({ ...x, [k]: v }))
    setMsg(null)
  }
  const addBank = () => {
    const name = bank.trim()
    if (!name) return
    if (s.edcBanks.some((b) => b.toLowerCase() === name.toLowerCase())) return setMsg({ ok: false, text: 'Bank sudah ada di daftar' })
    if (s.edcBanks.length >= 10) return setMsg({ ok: false, text: 'Maksimal 10 bank' })
    set('edcBanks', [...s.edcBanks, name])
    setBank('')
  }

  const save = async () => {
    const r = paymentSettingsSchema.safeParse(normalizePaymentSettings(s))
    if (!r.success) return setMsg({ ok: false, text: r.error.issues[0].message })
    if (r.data.ojolOn && activeChannels(r.data).length === 0) return setMsg({ ok: false, text: 'Pilih minimal satu kanal ojol, atau matikan pesanan ojol' })
    setSaving(true)
    setMsg(null)
    try {
      setS(await container().admin.savePaymentSettings(r.data))
      setMsg({ ok: true, text: t('pm.saved') })
      void useSyncStore.getState().syncNow({ pull: true })
    } catch (e) {
      setMsg({ ok: false, text: errorMessage(e) })
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="mx-auto flex max-w-[860px] flex-col gap-5">
      <PageHeader
        title={t('pm.title')}
        sub={t('pm.sub')}
        action={
          <Button size="lg" onClick={save} loading={saving}>
            {t('pm.save')}
          </Button>
        }
      />
      {msg && (msg.ok ? <InsetCard className="text-sm font-semibold text-success" role="status">{msg.text}</InsetCard> : <ErrorBox text={te(msg.text)!} />)}

      <Card className="flex flex-col gap-4 p-5">
        <CardTitle>{t('pm.methods')}</CardTitle>
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-col gap-0.5">
            <span className="text-[15px] font-semibold">{t('pm.cash')}</span>
            <span className="text-[13px] text-ink-muted">{t('pm.cashHint')}</span>
          </div>
          <Badge tone="success">{t('pm.alwaysOn')}</Badge>
        </div>
        <Switch label={t('pm.qris')} hint={t('pm.qrisHint')} checked={s.qrisOn} onChange={(on) => set('qrisOn', on)} />
        {s.qrisOn && <TextField label={t('pm.qrisLabel')} placeholder={t('pm.qrisLabelPlaceholder')} value={s.qrisLabel} maxLength={60} onChange={(e) => set('qrisLabel', e.target.value)} />}
        <Switch label={t('pm.edc')} hint={t('pm.edcHint')} checked={s.edcOn} onChange={(on) => set('edcOn', on)} />
        {s.edcOn && (
          <div className="flex flex-col gap-2">
            <span className="text-sm font-semibold">{t('pm.banks')}</span>
            <span className="text-[13px] text-ink-muted">{t('pm.banksHint')}</span>
            {s.edcBanks.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {s.edcBanks.map((b) => (
                  <span key={b} className="flex items-center gap-1 rounded-control border border-line bg-page py-1 pr-1 pl-3.5 text-[15px] font-bold">
                    {b}
                    <button
                      type="button"
                      aria-label={t('pm.removeBank', { name: b })}
                      onClick={() => set('edcBanks', s.edcBanks.filter((x) => x !== b))}
                      className="flex size-11 cursor-pointer items-center justify-center rounded-control border-0 bg-transparent text-ink-muted hover:bg-sunken active:bg-sunken"
                    >
                      <Icon name="x" size={16} />
                    </button>
                  </span>
                ))}
              </div>
            )}
            <form
              className="flex items-start gap-2"
              onSubmit={(e) => {
                e.preventDefault()
                addBank()
              }}
            >
              <TextField wrapperClassName="flex-1" label={<span className="sr-only">{t('pm.bankName')}</span>} placeholder={t('pm.bankPlaceholder')} value={bank} maxLength={30} onChange={(e) => setBank(e.target.value)} />
              <Button type="submit" variant="secondary" className="h-12" disabled={!bank.trim()}>
                <Icon name="plus" size={16} /> {t('pm.addBank')}
              </Button>
            </form>
          </div>
        )}
        <InsetCard className="flex items-center gap-2 px-3 py-2.5 text-[13px] text-ink-soft">
          <Icon name="info" size={16} /> {t('pm.manualNote')}
        </InsetCard>
      </Card>

      <Card className="flex flex-col gap-4 p-5">
        <CardTitle>{t('pm.ojol')}</CardTitle>
        <Switch label={t('pm.ojolOn')} hint={t('pm.ojolHint')} checked={s.ojolOn} onChange={(on) => set('ojolOn', on)} />
        {s.ojolOn && (
          <div className="grid gap-3 sm:grid-cols-3">
            {channelSchema.options.map((c) => (
              <InsetCard key={c}>
                <Switch label={channelLabel[c]} checked={s.channels[c]} onChange={(on) => set('channels', { ...s.channels, [c]: on })} />
              </InsetCard>
            ))}
          </div>
        )}
        <span className="text-[13px] text-ink-muted">{t('pm.ojolPriceNote')}</span>
      </Card>
    </div>
  )
}
