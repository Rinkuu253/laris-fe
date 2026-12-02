import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Button, Card, CardTitle, Segmented, SelectField, Switch, TextAreaField, TextField } from '../../components/ui'
import { ReceiptPreview } from '../receipt/ReceiptPreview'
import { ErrorBox } from '../auth/LoginPage'
import { usePrinterStore } from '../../stores/printer-store'
import { container } from '@/di/container'
import { defaultReceiptSettings, receiptSettingsSchema, type ReceiptSettings } from '@/domain/entities/receipt-settings'
import { defaultOutletProfile, type OutletProfile } from '@/domain/entities/outlet-profile'
import { buildReceipt } from '@/domain/usecases/build-receipt'
import { calculateTotals } from '@/domain/usecases/calculate-totals'
import type { OrderLine, PaidOrder } from '@/domain/entities/order'
import type { PrinterKind, SystemPrintMode, SystemPrinter } from '@/domain/services/printer'
import { errorMessage } from '@/core/lib/result'
import { toLocalIso } from '@/core/lib/date'
import { useT, useTErr } from '../../i18n/useT'

const sampleLines: OrderLine[] = [
  { id: '1', menuItemId: 'm1', isCustom: false, name: 'Kopi Susu Gula Aren', unitPrice: 22000, menuPrice: 22000, qty: 2, note: null, addons: [{ addonId: 'a', name: 'Extra shot', price: 5000, isCustom: false }] },
  { id: '2', menuItemId: null, isCustom: true, name: 'Teh tarik less sugar', unitPrice: 18000, menuPrice: null, qty: 1, note: null, addons: [] },
  { id: '3', menuItemId: 'm6', isCustom: false, name: 'Croissant Butter', unitPrice: 22000, menuPrice: 22000, qty: 1, note: null, addons: [], discount: { discountId: 'd', name: 'Happy hour', kind: 'amount', value: 5000, maxAmount: null } },
]

function sampleOrder(s: ReceiptSettings): PaidOrder {
  const t = calculateTotals(sampleLines, s)
  const now = toLocalIso()
  return {
    id: 'x', number: 'KSR1-20261129-0043', deviceId: 'd', shiftId: 's', employeeId: 'e', employeeName: 'Rina', orderType: 'dine_in', channel: null, table: null,
    lines: sampleLines, ...t, taxIncluded: s.taxOn && s.priceIncludesTax, createdAt: now, paidAt: now, syncStatus: 'local',
    payments: [{ id: 'p', method: 'cash', amount: t.total, received: Math.ceil(t.total / 50000) * 50000, change: Math.ceil(t.total / 50000) * 50000 - t.total, reference: null }],
  }
}

/** Pengaturan struk custom (header, footer, service, pajak) dan printer thermal perangkat ini. Identitas dari Profil outlet. */
export function ReceiptSettingsPage() {
  const [s, setS] = useState<ReceiptSettings>(defaultReceiptSettings)
  const [outlet, setOutlet] = useState<OutletProfile>(defaultOutletProfile())
  const [loaded, setLoaded] = useState(false)
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const printer = usePrinterStore()
  const t = useT()
  const te = useTErr()

  useEffect(() => {
    container()
      .admin.receiptSettings()
      .then((r) => setS(r))
      .catch(async () => setS(await container().catalog.receiptSettings()))
      .finally(() => setLoaded(true))
    container()
      .admin.outletProfile()
      .then(setOutlet)
      .catch(async () => setOutlet(await container().catalog.outletProfile()))
  }, [])

  const set = <K extends keyof ReceiptSettings>(k: K, v: ReceiptSettings[K]) => setS((x) => ({ ...x, [k]: v }))
  const preview = useMemo(() => buildReceipt(sampleOrder(s), s, outlet), [s, outlet])

  const save = async () => {
    const r = receiptSettingsSchema.safeParse(s)
    if (!r.success) {
      setMsg({ ok: false, text: r.error.issues[0].message })
      return
    }
    setSaving(true)
    setMsg(null)
    try {
      const saved = await container().admin.saveReceiptSettings(r.data)
      await container().catalog.saveReceiptSettings(saved)
      setMsg({ ok: true, text: t('rcp.saved') })
    } catch (e) {
      setMsg({ ok: false, text: errorMessage(e) })
    } finally {
      setSaving(false)
    }
  }

  const [winList, setWinList] = useState<SystemPrinter[]>([])
  const [finding, setFinding] = useState(false)
  const findWindowsPrinters = async () => {
    setFinding(true)
    setMsg(null)
    try {
      const list = await printer.listWindowsPrinters()
      setWinList(list)
      // Belum ada pilihan: pakai printer default Windows.
      if (!printer.windowsPrinter && list.length) printer.setWindowsPrinter((list.find((p) => p.isDefault) ?? list[0]).name)
      setMsg({ ok: true, text: t('rcp.winFound', { count: list.length }) })
    } catch (e) {
      setMsg({ ok: false, text: errorMessage(e) })
    } finally {
      setFinding(false)
    }
  }

  const testPrint = async () => {
    try {
      await printer.print(preview)
      setMsg({ ok: true, text: t('rcp.testSent') })
    } catch (e) {
      setMsg({ ok: false, text: errorMessage(e) })
    }
  }

  return (
    <div className="mx-auto flex max-w-[1200px] flex-col gap-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="m-0 text-[28px] font-extrabold tracking-tight">{t('rcp.title')}</h1>
          <span className="text-[15px] text-ink-muted">{t('rcp.sub')}</span>
        </div>
        <Button size="lg" onClick={save} loading={saving} disabled={!loaded}>
          {t('rcp.save')}
        </Button>
      </header>
      {msg && (msg.ok ? <div role="status" className="rounded-control bg-success-soft px-3.5 py-3 text-sm font-semibold text-success">{msg.text}</div> : <ErrorBox text={te(msg.text)!} />)}

      <div className="flex flex-wrap items-start gap-5">
        <div className="flex min-w-0 flex-[1_1_520px] flex-col gap-5">
          <Card className="flex flex-col gap-4">
            <CardTitle>{t('rcp.identity')}</CardTitle>
            <p className="m-0 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-control bg-page px-3.5 py-3 text-sm text-ink-soft">
              {t('rcp.identityMoved')}
              <Link to="/admin/outlet" className="font-semibold text-brand">
                {t('rcp.openOutlet')}
              </Link>
            </p>
            <Switch label={t('rcp.printLogo')} hint={t('rcp.printLogoHint')} checked={s.printLogo} onChange={(v) => set('printLogo', v)} />
          </Card>
          <Card className="flex flex-col gap-4">
            <CardTitle>{t('rcp.texts')}</CardTitle>
            <TextAreaField label={t('rcp.header')} value={s.header} onChange={(e) => set('header', e.target.value)} maxLength={128} />
            <TextAreaField label={t('rcp.footer')} value={s.footer} onChange={(e) => set('footer', e.target.value)} maxLength={160} hint={t('rcp.footerHint')} />
          </Card>
          <Card className="flex flex-col gap-4">
            <CardTitle>{t('rcp.charges')}</CardTitle>
            <Switch label={t('rcp.service')} checked={s.serviceOn} onChange={(v) => set('serviceOn', v)} />
            {s.serviceOn && <PercentField label={t('rcp.servicePct')} value={s.servicePct} onChange={(v) => set('servicePct', v)} />}
            <Switch label={t('rcp.tax')} checked={s.taxOn} onChange={(v) => set('taxOn', v)} />
            {s.taxOn && (
              <div className="flex flex-wrap items-end gap-4">
                <Segmented label={t('rcp.taxType')} value={s.taxType} options={[{ value: 'PB1', label: 'PB1' }, { value: 'PPN', label: 'PPN' }]} onChange={(v) => set('taxType', v)} />
                <PercentField label={t('rcp.taxPct')} value={s.taxPct} onChange={(v) => set('taxPct', v)} />
              </div>
            )}
            {s.taxOn && <Switch label={t('rcp.taxIncluded')} checked={s.priceIncludesTax} onChange={(v) => set('priceIncludesTax', v)} />}
            <Switch label={t('rcp.round')} checked={s.roundTo100} onChange={(v) => set('roundTo100', v)} />
            <p className="m-0 text-[13px] text-ink-muted">{t('rcp.order')}</p>
          </Card>
          <Card className="flex flex-col gap-3">
            <CardTitle>{t('rcp.show')}</CardTitle>
            <Switch label={t('rcp.showCashier')} checked={s.showCashier} onChange={(v) => set('showCashier', v)} />
            <Switch label={t('rcp.showOrderType')} checked={s.showOrderType} onChange={(v) => set('showOrderType', v)} />
            <Switch label={t('rcp.showAddons')} checked={s.showAddons} onChange={(v) => set('showAddons', v)} />
          </Card>
          <Card className="flex flex-col gap-4">
            <CardTitle>{t('rcp.printer')}</CardTitle>
            <SelectField label={t('rcp.printMode')} value={printer.kind} onChange={(e) => printer.setKind(e.target.value as PrinterKind)}>
              <option value="windows">{t('rcp.windows')}</option>
              <option value="bluetooth">{t('rcp.bt')}</option>
              <option value="browser">{t('rcp.browser')}</option>
            </SelectField>
            {printer.kind === 'windows' && (
              <div className="flex flex-col gap-3">
                <div className="flex flex-wrap items-end gap-2">
                  <SelectField
                    wrapperClassName="min-w-0 flex-[1_1_260px]"
                    label={t('rcp.winPrinter')}
                    value={printer.windowsPrinter ?? ''}
                    onChange={(e) => printer.setWindowsPrinter(e.target.value || null)}
                  >
                    <option value="">{t('rcp.winNone')}</option>
                    {printer.windowsPrinter && !winList.some((p) => p.name === printer.windowsPrinter) && <option value={printer.windowsPrinter}>{printer.windowsPrinter}</option>}
                    {winList.map((p) => (
                      <option key={p.name} value={p.name}>
                        {p.isDefault ? t('rcp.winDefault', { name: p.name }) : p.name}
                      </option>
                    ))}
                  </SelectField>
                  <Button variant="secondary" className="h-12" onClick={findWindowsPrinters} loading={finding}>
                    {t('rcp.winRefresh')}
                  </Button>
                </div>
                <SelectField label={t('rcp.winMode')} value={printer.windowsMode} onChange={(e) => printer.setWindowsMode(e.target.value as SystemPrintMode)}>
                  <option value="driver">{t('rcp.winModeDriver')}</option>
                  <option value="escpos">{t('rcp.winModeRaw')}</option>
                </SelectField>
                <TextField label={t('rcp.bridgeUrl')} value={printer.bridgeUrl} onChange={(e) => printer.setBridgeUrl(e.target.value)} inputMode="url" spellCheck={false} />
              </div>
            )}
            <Switch label={t('rcp.autoPrint')} checked={printer.autoPrint} onChange={printer.setAutoPrint} />
            <div className="flex flex-wrap gap-2">
              {printer.kind === 'bluetooth' && (
                <Button variant="secondary" onClick={() => printer.connect().then(() => setMsg({ ok: true, text: t('rcp.connected') })).catch((e) => setMsg({ ok: false, text: errorMessage(e) }))}>
                  {printer.connectedName ? t('rcp.connectedTo', { name: printer.connectedName }) : t('rcp.findPrinter')}
                </Button>
              )}
              <Button variant="secondary" onClick={testPrint}>
                {t('rcp.testPrint')}
              </Button>
            </div>
            <p className="m-0 text-[13px] text-ink-muted">{printer.kind === 'windows' ? t('rcp.winNote') : t('rcp.btNote')}</p>
          </Card>
        </div>
        <div className="flex-none lg:sticky lg:top-6">
          <ReceiptPreview lines={preview} label={t('rcp.preview')} />
          <p className="m-0 mt-2 max-w-[300px] text-[12px] text-ink-muted">{t('rcp.previewNote')}</p>
        </div>
      </div>
    </div>
  )
}

function PercentField({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  return (
    <TextField
      wrapperClassName="w-40"
      label={`${label} (%)`}
      inputMode="decimal"
      value={String(value)}
      onChange={(e) => onChange(Math.min(30, Math.max(0, parseFloat(e.target.value.replace(',', '.')) || 0)))}
    />
  )
}
