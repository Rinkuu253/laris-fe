import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Badge, Button, Card, CardTitle, Dialog, Icon, InsetCard, Switch, TextField } from '../../components/ui'
import { ErrorBox } from '../auth/LoginPage'
import { PageHeader } from './shared'
import { useBillsStore } from '../../stores/bills-store'
import { useSyncStore } from '../../stores/sync-store'
import { useTaxStore } from '../../stores/tax-store'
import { container } from '@/di/container'
import { channelLabel, channelSchema } from '@/domain/entities/order'
import { activeChannels, defaultPaymentSettings, normalizePaymentSettings, paymentSettingsSchema, type PaymentSettings } from '@/domain/entities/payment-settings'
import { defaultReceiptSettings, type ReceiptSettings } from '@/domain/entities/receipt-settings'
import { taxNatureLabel } from '@/domain/entities/tax'
import { errorMessage } from '@/core/lib/result'
import { useBilingual, useT, useTErr } from '../../i18n/useT'

/** Metode bayar, pembulatan Rp100, ringkasan pajak aktif, bank EDC, dan kanal ojol. Tunai selalu aktif. */
export function PaymentSettingsPage() {
  const t = useT()
  const bi = useBilingual()
  const te = useTErr()
  const navigate = useNavigate()
  const [s, setS] = useState<PaymentSettings>(defaultPaymentSettings)
  const [rcp, setRcp] = useState<ReceiptSettings>(defaultReceiptSettings)
  const [bank, setBank] = useState('')
  const [unpaidBills, setUnpaidBills] = useState(0)
  const [checkingBills, setCheckingBills] = useState(false)
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const taxRules = useTaxStore((st) => st.rules)

  useEffect(() => {
    container()
      .admin.paymentSettings()
      .then(setS)
      .catch(async (e) => {
        setMsg({ ok: false, text: errorMessage(e) })
        setS(await container().catalog.paymentSettings())
      })
    container()
      .admin.receiptSettings()
      .then(setRcp)
      .catch(async () => setRcp(await container().catalog.receiptSettings()))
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

  const toggleOpenBill = async (on: boolean) => {
    if (checkingBills) return
    if (on) return set('openBillOn', true)
    // Server tahu bill dari semua perangkat; saat offline pakai salinan di perangkat ini.
    const local = useBillsStore.getState().bills.length
    setCheckingBills(true)
    const count = await container()
      .admin.openBillCount()
      .then((n) => n ?? local)
      .catch(() => local)
    setCheckingBills(false)
    if (count > 0) setUnpaidBills(count)
    else set('openBillOn', false)
  }

  const save = async () => {
    const r = paymentSettingsSchema.safeParse(normalizePaymentSettings(s))
    if (!r.success) return setMsg({ ok: false, text: r.error.issues[0].message })
    if (r.data.ojolOn && activeChannels(r.data).length === 0) return setMsg({ ok: false, text: 'Pilih minimal satu kanal ojol, atau matikan pesanan ojol' })
    setSaving(true)
    setMsg(null)
    try {
      const [savedPay, savedRcp] = await Promise.all([
        container().admin.savePaymentSettings(r.data),
        container().admin.saveReceiptSettings(rcp),
      ])
      setS(savedPay)
      setRcp(savedRcp)
      if (r.data.openBillOn && !savedPay.openBillOn) setMsg({ ok: false, text: 'Open bill belum bisa dinyalakan karena server belum diperbarui. Pengaturan lain sudah tersimpan.' })
      else setMsg({ ok: true, text: t('pm.saved') })
      void useSyncStore.getState().syncNow({ pull: true })
    } catch (e) {
      setMsg({ ok: false, text: errorMessage(e) })
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="mx-auto flex max-w-[1160px] flex-col gap-3.5 lg:gap-4">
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

      <div className="grid grid-cols-1 items-start gap-3.5 md:grid-cols-12 lg:gap-4">
        {/* Kolom Kiri (7/12): Metode Pembayaran + Pembulatan & Ringkasan Pajak Aktif */}
        <div className="flex flex-col gap-3.5 md:col-span-7 lg:gap-4">
          <Card className="flex flex-col gap-3.5 p-4 lg:p-5">
            <CardTitle className="text-sm lg:text-base">{t('pm.methods')}</CardTitle>
            <div className="flex items-start justify-between gap-3">
              <div className="flex flex-col gap-0.5">
                <span className="text-sm font-semibold lg:text-[15px]">{t('pm.cash')}</span>
                <span className="text-xs text-ink-muted lg:text-[13px]">{t('pm.cashHint')}</span>
              </div>
              <Badge tone="success">{t('pm.alwaysOn')}</Badge>
            </div>
            <Switch label={t('pm.qris')} hint={t('pm.qrisHint')} checked={s.qrisOn} onChange={(on) => set('qrisOn', on)} />
            {s.qrisOn && <TextField label={t('pm.qrisLabel')} placeholder={t('pm.qrisLabelPlaceholder')} value={s.qrisLabel} maxLength={60} onChange={(e) => set('qrisLabel', e.target.value)} />}
            <Switch label={t('pm.edc')} hint={t('pm.edcHint')} checked={s.edcOn} onChange={(on) => set('edcOn', on)} />
            {s.edcOn && (
              <div className="flex flex-col gap-2">
                <span className="text-xs font-semibold lg:text-sm">{t('pm.banks')}</span>
                <span className="text-xs text-ink-muted">{t('pm.banksHint')}</span>
                {s.edcBanks.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {s.edcBanks.map((b) => (
                      <span key={b} className="flex items-center gap-1 rounded-control border border-line bg-page py-0.5 pr-1 pl-3 text-xs font-bold lg:text-sm">
                        {b}
                        <button
                          type="button"
                          aria-label={t('pm.removeBank', { name: b })}
                          onClick={() => set('edcBanks', s.edcBanks.filter((x) => x !== b))}
                          className="flex size-8 cursor-pointer items-center justify-center rounded-control border-0 bg-transparent text-ink-muted hover:bg-sunken active:bg-sunken"
                        >
                          <Icon name="x" size={14} />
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
                  <Button type="submit" variant="secondary" className="h-9 lg:h-12" disabled={!bank.trim()}>
                    <Icon name="plus" size={15} /> {t('pm.addBank')}
                  </Button>
                </form>
              </div>
            )}
            <InsetCard className="flex items-center gap-2 px-3 py-2 text-xs text-ink-soft lg:text-[13px]">
              <Icon name="info" size={15} className="flex-none" /> {t('pm.manualNote')}
            </InsetCard>
          </Card>

          <Card className="flex flex-col gap-3.5 p-4 lg:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle className="text-sm lg:text-base">{bi('Pembulatan & Pajak', 'Rounding & Taxes')}</CardTitle>
              <Button variant="secondary" size="sm" onClick={() => navigate('/admin/pajak')}>
                {bi('Atur di Produk → Pajak', 'Manage in Products → Taxes')}
              </Button>
            </div>
            <Switch
              label={bi('Bulatkan total ke kelipatan Rp100', 'Round total to nearest Rp100')}
              hint={bi('Pembulatan diterapkan di akhir setelah perhitungan pajak.', 'Rounding is applied at the end after tax calculation.')}
              checked={rcp.roundTo100}
              onChange={(on) => {
                setRcp((x) => ({ ...x, roundTo100: on }))
                setMsg(null)
              }}
            />
            <div className="flex flex-col gap-2 border-t border-line-soft pt-3">
              <span className="text-[11px] font-bold tracking-wider text-ink-muted uppercase">
                {bi('Pajak & Biaya Aktif (dari Produk → Pajak)', 'Active Taxes & Charges (from Products → Taxes)')}
              </span>
              {taxRules.filter((x) => x.active).length > 0 ? (
                <div className="flex flex-col gap-1.5">
                  {taxRules
                    .filter((x) => x.active)
                    .map((rule) => (
                      <div
                        key={rule.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-line-soft bg-page px-3 py-2 text-xs lg:text-sm"
                      >
                        <div className="min-w-0">
                          <span className="font-bold text-ink">{rule.name}</span>
                          <span className="ml-1.5 text-[11px] text-ink-muted">
                            · {rule.nature === 'exclusive' ? bi(taxNatureLabel.exclusive, 'Excluded from price') : bi(taxNatureLabel.inclusive, 'Included in price')}
                          </span>
                        </div>
                        <Badge tone="brand">
                          {rule.pct}% · {rule.productIds.length} {bi('produk', 'items')}
                        </Badge>
                      </div>
                    ))}
                </div>
              ) : (
                <p className="m-0 text-xs text-ink-muted lg:text-sm">
                  {bi('Belum ada pajak aktif. Aktifkan di menu Produk → Pajak.', 'No active taxes yet. Enable them in Products → Taxes.')}
                </p>
              )}
              <span className="text-xs text-ink-muted">
                {bi(
                  'Aturan: Pajak & biaya layanan dihitung paralel dari harga produk setelah diskon. Pesanan Ojek online otomatis bebas pajak.',
                  'Rule: Taxes & service charges are calculated in parallel from post-discount item price. Online delivery orders are automatically tax-free.',
                )}
              </span>
            </div>
          </Card>
        </div>

        {/* Kolom Kanan (5/12 sticky): Open bill + Pesanan Ojek Online */}
        <div className="flex flex-col gap-3.5 md:sticky md:top-[68px] md:col-span-5 lg:top-6 lg:gap-4">
          <Card className="flex flex-col gap-3.5 p-4 lg:p-5">
            <CardTitle className="text-sm lg:text-base">{t('pm.openBill')}</CardTitle>
            <Switch label={t('pm.openBillOn')} hint={t('pm.openBillHint')} checked={s.openBillOn} onChange={(on) => void toggleOpenBill(on)} />
          </Card>
          <Card className="flex flex-col gap-3.5 p-4 lg:p-5">
            <CardTitle className="text-sm lg:text-base">{t('pm.ojol')}</CardTitle>
            <Switch label={t('pm.ojolOn')} hint={t('pm.ojolHint')} checked={s.ojolOn} onChange={(on) => set('ojolOn', on)} />
            {s.ojolOn && (
              <div className="flex flex-col gap-2">
                {channelSchema.options.map((c) => (
                  <InsetCard key={c} className="px-3.5 py-2.5">
                    <Switch label={channelLabel[c]} checked={s.channels[c]} onChange={(on) => set('channels', { ...s.channels, [c]: on })} />
                  </InsetCard>
                ))}
              </div>
            )}
            <span className="text-xs text-ink-muted">{t('pm.ojolPriceNote')}</span>
          </Card>
        </div>
      </div>

      <Dialog open={unpaidBills > 0} onClose={() => setUnpaidBills(0)} title={t('pm.openBillOffTitle', { count: unpaidBills })} description={t('pm.openBillOffBody')}>
        <div className="flex gap-2">
          <Button variant="secondary" size="lg" className="flex-1" onClick={() => setUnpaidBills(0)}>
            {t('common.cancel')}
          </Button>
          <Button
            size="lg"
            className="flex-1"
            onClick={() => {
              set('openBillOn', false)
              setUnpaidBills(0)
            }}
          >
            {t('pm.openBillOffConfirm')}
          </Button>
        </div>
      </Dialog>
    </div>
  )
}
