import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Badge, Button, Card, CardTitle, Icon, type IconName, Segmented, Switch, TextAreaField, TextField } from '../../components/ui'
import { AdminPageHeader } from '../../components/layout/AdminHeaderContext'
import { ReceiptPreview } from '../receipt/ReceiptPreview'
import { ErrorBox } from '../auth/LoginPage'
import { usePrinterStore } from '../../stores/printer-store'
import { useCashierStore } from '../../stores/cashier-store'
import { useTaxStore } from '../../stores/tax-store'
import { canEditReceiptSettings, roleLabel } from '@/domain/entities/employee'
import { container } from '@/di/container'
import { defaultReceiptSettings, receiptSettingsSchema, type ReceiptSettings } from '@/domain/entities/receipt-settings'
import { defaultOutletProfile, type OutletProfile } from '@/domain/entities/outlet-profile'
import { buildReceipt } from '@/domain/receipt'
import { calculateTotalsWithTaxes } from '@/domain/usecases/calculate-totals'
import type { TaxRule } from '@/domain/entities/tax'
import type { OrderLine, PaidOrder } from '@/domain/entities/order'
import type { BluetoothTransport, PrinterKind, SystemPrintMode, SystemPrinter } from '@/domain/services/printer'
import { errorMessage, isAppError } from '@/core/lib/result'
import { toLocalIso } from '@/core/lib/date'
import { useT, useTErr } from '../../i18n/useT'
import type { MessageKey } from '../../i18n/messages'
import { cn } from '@/core/lib/cn'

const sampleLines: OrderLine[] = [
  { id: '1', menuItemId: 'm1', isCustom: false, name: 'Kopi Susu Gula Aren', unitPrice: 22000, menuPrice: 22000, qty: 2, note: null, addons: [{ addonId: 'a', name: 'Extra shot', price: 5000, isCustom: false }] },
  { id: '2', menuItemId: null, isCustom: true, name: 'Teh tarik less sugar', unitPrice: 18000, menuPrice: null, qty: 1, note: null, addons: [] },
  { id: '3', menuItemId: 'm6', isCustom: false, name: 'Croissant Butter', unitPrice: 22000, menuPrice: 22000, qty: 1, note: null, addons: [], discount: { discountId: 'd', name: 'Happy hour', kind: 'amount', value: 5000, maxAmount: null } },
]

function sampleOrder(s: ReceiptSettings, taxRules: TaxRule[]): PaidOrder {
  const sampleRules = taxRules.map((r) => ({ ...r, productIds: [...r.productIds, 'm1', 'm6', 'manual'] }))
  const { taxBreakdown, taxIncluded, ...t } = calculateTotalsWithTaxes(sampleLines, s.roundTo100, 'dine_in', null, sampleRules)
  const now = toLocalIso()
  return {
    id: 'x', number: 'KSR1-20261129-0043', deviceId: 'd', shiftId: 's', employeeId: 'e', employeeName: 'Rina', orderType: 'dine_in', channel: null, table: null,
    lines: sampleLines, ...t, taxBreakdown, taxIncluded, createdAt: now, paidAt: now, syncStatus: 'local',
    payments: [{ id: 'p', method: 'cash', amount: t.total, received: Math.ceil(t.total / 50000) * 50000, change: Math.ceil(t.total / 50000) * 50000 - t.total, reference: null }],
  }
}

/** Pengaturan struk custom (header, footer, service, pajak) dan printer thermal perangkat ini. Identitas dari Profil outlet. */
export function ReceiptSettingsPage() {
  const [s, setS] = useState<ReceiptSettings>(defaultReceiptSettings)
  const [savedSnap, setSavedSnap] = useState<ReceiptSettings | null>(null)
  const [outlet, setOutlet] = useState<OutletProfile>(defaultOutletProfile())
  const [loaded, setLoaded] = useState(false)
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [printerMsg, setPrinterMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const printer = usePrinterStore()
  const cashier = useCashierStore((st) => st.cashier)
  const taxRules = useTaxStore((st) => st.rules)
  const fullAccess = canEditReceiptSettings(cashier?.role)
  const t = useT()
  const te = useTErr()
  const btSup = useMemo(() => container().printers.bluetooth.supportedTransports(), [])

  useEffect(() => {
    container()
      .admin.receiptSettings()
      .then((r) => {
        setS(r)
        setSavedSnap(r)
      })
      .catch(async () => {
        const local = await container().catalog.receiptSettings()
        setS(local)
        setSavedSnap(local)
      })
      .finally(() => setLoaded(true))
    container()
      .admin.outletProfile()
      .then(setOutlet)
      .catch(async () => setOutlet(await container().catalog.outletProfile()))
  }, [])

  const set = <K extends keyof ReceiptSettings>(k: K, v: ReceiptSettings[K]) => {
    setS((x) => ({ ...x, [k]: v }))
    setMsg(null)
  }
  const isDirty = loaded && savedSnap !== null && JSON.stringify(s) !== JSON.stringify(savedSnap)
  const preview = useMemo(() => buildReceipt(sampleOrder(s, taxRules), s, outlet), [s, outlet, taxRules])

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
      setS(saved)
      setSavedSnap(saved)
      setMsg({ ok: true, text: t('rcp.saved') })
    } catch (e) {
      setMsg({ ok: false, text: errorMessage(e) })
    } finally {
      setSaving(false)
    }
  }

  const [winList, setWinList] = useState<SystemPrinter[]>([])
  const [finding, setFinding] = useState(false)
  const [connecting, setConnecting] = useState(false)
  const [testing, setTesting] = useState(false)

  const findWindowsPrinters = async () => {
    setFinding(true)
    setPrinterMsg(null)
    try {
      const list = await printer.listWindowsPrinters()
      setWinList(list)
      // Belum ada pilihan: pakai printer default Windows.
      if (!printer.windowsPrinter && list.length) printer.setWindowsPrinter((list.find((p) => p.isDefault) ?? list[0]).name)
      setPrinterMsg({ ok: true, text: t('rcp.winFound', { count: list.length }) })
    } catch (e) {
      setPrinterMsg({ ok: false, text: errorMessage(e) })
    } finally {
      setFinding(false)
    }
  }

  const pickBluetoothPrinter = async () => {
    setConnecting(true)
    setPrinterMsg(null)
    try {
      await printer.connect()
      setPrinterMsg({ ok: true, text: t('rcp.printerSavedMsg') })
    } catch (e) {
      if (isAppError(e) && e.code === 'PICKER_CANCELLED') return
      setPrinterMsg({ ok: false, text: errorMessage(e) })
    } finally {
      setConnecting(false)
    }
  }

  const savePrinter = async () => {
    setPrinterMsg(null)
    if (printer.kind === 'bluetooth' && !printer.connectedName) {
      await pickBluetoothPrinter()
      return
    }
    if (printer.kind === 'windows' && !printer.windowsPrinter) {
      await findWindowsPrinters()
      return
    }
    setPrinterMsg({ ok: true, text: t('rcp.printerSavedMsg') })
  }

  const testPrint = async () => {
    setTesting(true)
    setPrinterMsg(null)
    try {
      await printer.print(preview)
      setPrinterMsg({ ok: true, text: printer.kind === 'browser' ? t('rcp.browserSent') : t('rcp.testSent') })
    } catch (e) {
      if (isAppError(e) && e.code === 'PICKER_CANCELLED') return
      setPrinterMsg({ ok: false, text: errorMessage(e) })
    } finally {
      setTesting(false)
    }
  }

  return (
    <div className="mx-auto flex max-w-[1200px] flex-col gap-5">
      <AdminPageHeader
        title={fullAccess ? t('rcp.title') : 'Perangkat printer'}
        subtitle={
          fullAccess
            ? t('rcp.sub')
            : `Akses ${cashier ? roleLabel[cashier.role] : 'petugas'}: hanya dapat mengganti perangkat printer.`
        }
        actions={
          fullAccess && isDirty ? (
            <Button size="lg" onClick={save} loading={saving} disabled={!loaded}>
              {t('rcp.save')}
            </Button>
          ) : undefined
        }
      />
      {!fullAccess && (
        <div className="rounded-control bg-core-soft px-4 py-3 text-sm font-semibold text-core">
          Pengaturan identitas dan teks struk hanya dapat diubah oleh <strong>Pemilik</strong>.
        </div>
      )}
      {msg && (msg.ok ? <StatusBox text={msg.text} /> : <ErrorBox text={te(msg.text)!} />)}

      <div
        className={
          fullAccess
            ? 'grid grid-cols-1 items-start gap-4 md:grid-cols-12'
            : 'mx-auto flex w-full max-w-[640px] flex-col gap-4'
        }
      >
        <div className={fullAccess ? 'flex min-w-0 flex-col gap-3.5 md:col-span-7 lg:gap-4' : 'flex min-w-0 flex-col gap-4'}>
          {fullAccess && (
            <>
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
              <Card className="flex flex-col gap-3">
                <CardTitle>{t('rcp.show')}</CardTitle>
                <Switch label={t('rcp.showCashier')} checked={s.showCashier} onChange={(v) => set('showCashier', v)} />
                <Switch label={t('rcp.showOrderType')} checked={s.showOrderType} onChange={(v) => set('showOrderType', v)} />
                <Switch label={t('rcp.showAddons')} checked={s.showAddons} onChange={(v) => set('showAddons', v)} />
              </Card>
            </>
          )}

          <Card className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle>{t('rcp.printer')}</CardTitle>
              <span className="text-xs font-medium text-ink-muted">{t('rcp.printerSavedAuto')}</span>
            </div>
            <PrinterKindPicker
              value={printer.kind}
              onChange={(k) => {
                setPrinterMsg(null)
                printer.setKind(k)
              }}
            />

            {printer.kind === 'bluetooth' && (
              <div className="flex flex-col gap-3">
                {btSup.spp && btSup.ble && (
                  <div className="flex flex-col gap-1.5">
                    <span className="text-sm font-semibold text-ink">{t('rcp.btType')}</span>
                    <Segmented<BluetoothTransport>
                      block
                      label={t('rcp.btType')}
                      value={printer.btTransport}
                      options={[
                        { value: 'spp', label: t('rcp.btTypeSpp') },
                        { value: 'ble', label: t('rcp.btTypeBle') },
                      ]}
                      onChange={(v) => {
                        setPrinterMsg(null)
                        printer.setBtTransport(v)
                      }}
                    />
                    <span className="text-[13px] text-ink-muted">{t('rcp.btTypeHint')}</span>
                  </div>
                )}
                <div className="flex items-center justify-between gap-2.5 rounded-control border border-line-soft bg-page px-3.5 py-2.5 text-xs lg:text-sm">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <Icon name="printer" size={18} className={printer.connectedName ? 'flex-none text-brand' : 'flex-none text-ink-muted'} />
                    <div className="min-w-0">
                      <div className={printer.connectedName ? 'truncate font-bold text-ink' : 'text-ink-muted'}>
                        {printer.connectedName
                          ? printer.btCustomName.trim() || printer.connectedName
                          : t('rcp.printerNotPicked')}
                      </div>
                      {printer.connectedName && (
                        <div className="text-[11px] text-ink-muted">
                          {printer.btTransport === 'spp' ? t('rcp.btTypeSpp') : t('rcp.btTypeBle')}
                        </div>
                      )}
                    </div>
                  </div>
                  {printer.connectedName && <Badge tone="success">{t('rcp.printerSaved')}</Badge>}
                </div>
                {printer.connectedName && printer.btTransport === 'spp' && (
                  <TextField
                    label={t('rcp.btName')}
                    placeholder={t('rcp.btNamePlaceholder')}
                    hint={t('rcp.btNameHint')}
                    maxLength={40}
                    value={printer.btCustomName}
                    onChange={(e) => printer.setBtCustomName(e.target.value)}
                  />
                )}
              </div>
            )}

            {printer.kind === 'windows' && (
              <div className="flex flex-col gap-3">
                <WindowsPrinterList
                  printers={winList}
                  value={printer.windowsPrinter}
                  finding={finding}
                  onFind={findWindowsPrinters}
                  onChange={(name) => {
                    setPrinterMsg(null)
                    printer.setWindowsPrinter(name)
                  }}
                />
                <div className="flex flex-col gap-1.5">
                  <span className="text-sm font-semibold text-ink">{t('rcp.winMode')}</span>
                  <Segmented<SystemPrintMode>
                    block
                    label={t('rcp.winMode')}
                    value={printer.windowsMode}
                    options={[
                      { value: 'driver', label: t('rcp.winModeDriver') },
                      { value: 'escpos', label: t('rcp.winModeRaw') },
                    ]}
                    onChange={printer.setWindowsMode}
                  />
                  <span className="text-[13px] text-ink-muted">{t('rcp.winModeHint')}</span>
                </div>
                <TextField label={t('rcp.bridgeUrl')} hint={t('rcp.bridgeHint')} value={printer.bridgeUrl} onChange={(e) => printer.setBridgeUrl(e.target.value)} inputMode="url" spellCheck={false} />
              </div>
            )}

            <Switch label={t('rcp.autoPrint')} checked={printer.autoPrint} onChange={printer.setAutoPrint} />

            {printerMsg && (printerMsg.ok ? <StatusBox text={printerMsg.text} /> : <ErrorBox text={te(printerMsg.text)!} />)}

            <div className="flex flex-wrap gap-2">
              {printer.kind === 'bluetooth' && (
                <Button variant="secondary" loading={connecting} onClick={pickBluetoothPrinter}>
                  {printer.connectedName
                    ? t('rcp.changePrinter', { name: printer.btCustomName.trim() || printer.connectedName })
                    : t('rcp.findPrinter')}
                </Button>
              )}
              <Button onClick={savePrinter} loading={connecting || finding}>
                {t('rcp.savePrinter')}
              </Button>
              <Button variant="secondary" loading={testing} onClick={testPrint}>
                {t('rcp.testPrint')}
              </Button>
            </div>
            <p className="m-0 text-[13px] text-ink-muted">{printer.kind === 'windows' ? t('rcp.winNote') : printer.kind === 'browser' ? t('rcp.browserNote') : t('rcp.btNote')}</p>
          </Card>
        </div>
        {fullAccess && (
          <Card className="flex flex-col items-center gap-2 p-4 md:sticky md:top-[68px] md:col-span-5 lg:top-6 lg:p-5">
            <ReceiptPreview lines={preview} label={t('rcp.preview')} />
            <p className="m-0 max-w-[280px] text-center text-[12px] text-ink-muted">{t('rcp.previewNote')}</p>
          </Card>
        )}
      </div>
    </div>
  )
}

const PRINTER_KINDS: ReadonlyArray<{ value: PrinterKind; icon: IconName; label: MessageKey; desc: MessageKey }> = [
  { value: 'bluetooth', icon: 'bluetooth', label: 'rcp.bt', desc: 'rcp.btDesc' },
  { value: 'browser', icon: 'window', label: 'rcp.browser', desc: 'rcp.browserDesc' },
  { value: 'windows', icon: 'usb', label: 'rcp.windows', desc: 'rcp.windowsDesc' },
]

/** Pilihan cara menyambung printer: kartu pilihan (radio), bukan dropdown, agar tiap opsi bisa dijelaskan singkat. */
function PrinterKindPicker({ value, onChange }: { value: PrinterKind; onChange: (k: PrinterKind) => void }) {
  const t = useT()
  return (
    <div className="flex flex-col gap-1.5">
      <span id="printer-kind-label" className="text-sm font-semibold text-ink">
        {t('rcp.printMode')}
      </span>
      <div role="radiogroup" aria-labelledby="printer-kind-label" className="grid gap-2 sm:grid-cols-3">
        {PRINTER_KINDS.map((k) => {
          const on = value === k.value
          return (
            <button
              key={k.value}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => onChange(k.value)}
              className={cn(
                'relative flex cursor-pointer items-start gap-3 rounded-control border-2 p-3 text-left transition-transform select-none active:scale-[0.98] sm:flex-col sm:gap-2',
                on ? 'border-brand bg-brand-soft' : 'border-line bg-card active:bg-sunken',
              )}
            >
              <span className={cn('flex size-9 flex-none items-center justify-center rounded-[8px]', on ? 'bg-brand text-white' : 'bg-sunken text-ink-soft')}>
                <Icon name={k.icon} size={18} />
              </span>
              <span className="flex min-w-0 flex-col gap-0.5 pr-6 sm:pr-0">
                <span className="text-[15px] font-bold text-ink">{t(k.label)}</span>
                <span className="text-[13px] leading-snug text-ink-muted">{t(k.desc)}</span>
              </span>
              <span
                className={cn(
                  'absolute top-3 right-3 flex size-5 items-center justify-center rounded-full border-2',
                  on ? 'border-brand bg-brand text-white' : 'border-line-strong bg-card',
                )}
              >
                {on && <Icon name="check" size={12} strokeWidth={3} />}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

/** Daftar printer Windows dari Laris Print Bridge sebagai kartu pilihan (radio). */
function WindowsPrinterList({
  printers,
  value,
  finding,
  onFind,
  onChange,
}: {
  printers: SystemPrinter[]
  value: string | null
  finding: boolean
  onFind: () => void
  onChange: (name: string) => void
}) {
  const t = useT()
  // Printer tersimpan tetap tampil walau belum dicari ulang (mis. setelah halaman dibuka lagi).
  const list = value && !printers.some((p) => p.name === value) ? [{ name: value, isDefault: false }, ...printers] : printers
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <span id="win-printer-label" className="text-sm font-semibold text-ink">
          {t('rcp.winPrinter')}
        </span>
        <Button variant="secondary" size="sm" onClick={onFind} loading={finding}>
          <Icon name="refresh" size={16} />
          {t('rcp.winRefresh')}
        </Button>
      </div>
      {list.length === 0 ? (
        <div className="flex items-center gap-2.5 rounded-control border border-dashed border-line bg-page px-3.5 py-3 text-[13px] text-ink-muted">
          <Icon name="printer" size={18} className="flex-none" />
          {t('rcp.winEmpty')}
        </div>
      ) : (
        <div role="radiogroup" aria-labelledby="win-printer-label" className="grid gap-2 sm:grid-cols-2">
          {list.map((p) => {
            const on = value === p.name
            return (
              <button
                key={p.name}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => onChange(p.name)}
                className={cn(
                  'flex min-h-14 cursor-pointer items-center gap-3 rounded-control border-2 px-3 py-2.5 text-left transition-transform select-none active:scale-[0.98]',
                  on ? 'border-brand bg-brand-soft' : 'border-line bg-card active:bg-sunken',
                )}
              >
                <Icon name="printer" size={18} className={cn('flex-none', on ? 'text-brand' : 'text-ink-muted')} />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-[15px] font-bold text-ink">{p.name}</span>
                  {p.isDefault && <span className="text-[12px] text-ink-muted">{t('rcp.winIsDefault')}</span>}
                </span>
                <span
                  className={cn(
                    'flex size-5 flex-none items-center justify-center rounded-full border-2',
                    on ? 'border-brand bg-brand text-white' : 'border-line-strong bg-card',
                  )}
                >
                  {on && <Icon name="check" size={12} strokeWidth={3} />}
                </span>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

function StatusBox({ text }: { text: string }) {
  return (
    <div role="status" className="rounded-control bg-success-soft px-3.5 py-3 text-sm font-semibold text-success">
      {text}
    </div>
  )
}
