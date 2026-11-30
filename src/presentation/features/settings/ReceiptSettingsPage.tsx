import { useEffect, useMemo, useState } from 'react'
import { Button, Card, CardTitle, Segmented, SelectField, Switch, TextAreaField, TextField } from '../../components/ui'
import { ReceiptPreview } from '../receipt/ReceiptPreview'
import { ErrorBox } from '../auth/LoginPage'
import { usePrinterStore } from '../../stores/printer-store'
import { container } from '@/di/container'
import { defaultReceiptSettings, receiptSettingsSchema, type ReceiptSettings } from '@/domain/entities/receipt-settings'
import { buildReceipt } from '@/domain/usecases/build-receipt'
import { calculateTotals } from '@/domain/usecases/calculate-totals'
import type { OrderLine, PaidOrder } from '@/domain/entities/order'
import { errorMessage } from '@/core/lib/result'
import { toLocalIso } from '@/core/lib/date'

const sampleLines: OrderLine[] = [
  { id: '1', menuItemId: 'm1', isCustom: false, name: 'Kopi Susu Gula Aren', unitPrice: 22000, menuPrice: 22000, qty: 2, note: null, addons: [{ addonId: 'a', name: 'Extra shot', price: 5000, isCustom: false }] },
  { id: '2', menuItemId: null, isCustom: true, name: 'Teh tarik less sugar', unitPrice: 18000, menuPrice: null, qty: 1, note: null, addons: [] },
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

/** Pengaturan struk custom (nama, alamat, header, footer, service, pajak) dan printer thermal perangkat ini. */
export function ReceiptSettingsPage() {
  const [s, setS] = useState<ReceiptSettings>(defaultReceiptSettings)
  const [loaded, setLoaded] = useState(false)
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const printer = usePrinterStore()

  useEffect(() => {
    container()
      .admin.receiptSettings()
      .then((r) => setS(r))
      .catch(async () => setS(await container().catalog.receiptSettings()))
      .finally(() => setLoaded(true))
  }, [])

  const set = <K extends keyof ReceiptSettings>(k: K, v: ReceiptSettings[K]) => setS((x) => ({ ...x, [k]: v }))
  const preview = useMemo(() => buildReceipt(sampleOrder(s), s), [s])

  const save = async () => {
    const r = receiptSettingsSchema.safeParse(s)
    if (!r.success) {
      setErrors(Object.fromEntries(r.error.issues.map((i) => [String(i.path[0]), i.message])))
      return
    }
    setErrors({})
    setSaving(true)
    setMsg(null)
    try {
      const saved = await container().admin.saveReceiptSettings(r.data)
      await container().catalog.saveReceiptSettings(saved)
      setMsg({ ok: true, text: 'Tersimpan. Perangkat lain mendapat pengaturan ini saat sinkron berikutnya.' })
    } catch (e) {
      setMsg({ ok: false, text: errorMessage(e) })
    } finally {
      setSaving(false)
    }
  }

  const testPrint = async () => {
    try {
      await printer.print(preview)
      setMsg({ ok: true, text: 'Tes cetak dikirim ke printer.' })
    } catch (e) {
      setMsg({ ok: false, text: errorMessage(e) })
    }
  }

  return (
    <div className="mx-auto flex max-w-[1200px] flex-col gap-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="m-0 text-[28px] font-extrabold tracking-tight">Struk dan printer</h1>
          <span className="text-[15px] text-ink-muted">Berlaku untuk semua perangkat kasir. Tersalin ke perangkat saat sinkron berikutnya.</span>
        </div>
        <Button size="lg" onClick={save} loading={saving} disabled={!loaded}>
          Simpan pengaturan
        </Button>
      </header>
      {msg && (msg.ok ? <div role="status" className="rounded-control bg-success-soft px-3.5 py-3 text-sm font-semibold text-success">{msg.text}</div> : <ErrorBox text={msg.text} />)}

      <div className="flex flex-wrap items-start gap-5">
        <div className="flex min-w-0 flex-[1_1_520px] flex-col gap-5">
          <Card className="flex flex-col gap-4">
            <CardTitle>Identitas kafe</CardTitle>
            <Switch label="Cetak logo" hint="Logo diubah jadi hitam putih, lebar maksimal 384 titik (48mm). Unggah logo menyusul." checked={s.printLogo} onChange={(v) => set('printLogo', v)} />
            <div className="grid gap-4 md:grid-cols-2">
              <TextField label="Nama kafe" value={s.name} onChange={(e) => set('name', e.target.value)} error={errors.name} maxLength={32} />
              <TextField label="Telepon atau media sosial" value={s.contact} onChange={(e) => set('contact', e.target.value)} maxLength={64} />
              <TextField label="Alamat" value={s.address} onChange={(e) => set('address', e.target.value)} maxLength={96} />
              <TextField label="NPWP (opsional)" value={s.npwp} onChange={(e) => set('npwp', e.target.value)} maxLength={32} />
            </div>
          </Card>
          <Card className="flex flex-col gap-4">
            <CardTitle>Teks header dan footer</CardTitle>
            <TextAreaField label="Header (di bawah alamat)" value={s.header} onChange={(e) => set('header', e.target.value)} maxLength={128} />
            <TextAreaField label="Footer (penutup struk)" value={s.footer} onChange={(e) => set('footer', e.target.value)} maxLength={160} hint="Satu baris struk 58mm muat 32 karakter. Baris lebih panjang dipotong ke baris berikutnya." />
          </Card>
          <Card className="flex flex-col gap-4">
            <CardTitle>Service charge, pajak, dan pembulatan</CardTitle>
            <Switch label="Service charge" checked={s.serviceOn} onChange={(v) => set('serviceOn', v)} />
            {s.serviceOn && <PercentField label="Persen service charge" value={s.servicePct} onChange={(v) => set('servicePct', v)} />}
            <Switch label="Pajak" checked={s.taxOn} onChange={(v) => set('taxOn', v)} />
            {s.taxOn && (
              <div className="flex flex-wrap items-end gap-4">
                <Segmented label="Jenis pajak" value={s.taxType} options={[{ value: 'PB1', label: 'PB1' }, { value: 'PPN', label: 'PPN' }]} onChange={(v) => set('taxType', v)} />
                <PercentField label="Persen pajak" value={s.taxPct} onChange={(v) => set('taxPct', v)} />
              </div>
            )}
            {s.taxOn && <Switch label="Harga menu sudah termasuk pajak" checked={s.priceIncludesTax} onChange={(v) => set('priceIncludesTax', v)} />}
            <Switch label="Bulatkan total ke Rp100 terdekat" checked={s.roundTo100} onChange={(v) => set('roundTo100', v)} />
            <p className="m-0 text-[13px] text-ink-muted">Urutan hitung: subtotal, lalu service charge dari subtotal, lalu pajak dari subtotal + service.</p>
          </Card>
          <Card className="flex flex-col gap-3">
            <CardTitle>Yang ditampilkan di struk</CardTitle>
            <Switch label="Nama kasir" checked={s.showCashier} onChange={(v) => set('showCashier', v)} />
            <Switch label="Tipe pesanan" checked={s.showOrderType} onChange={(v) => set('showOrderType', v)} />
            <Switch label="Rincian add-on" checked={s.showAddons} onChange={(v) => set('showAddons', v)} />
          </Card>
          <Card className="flex flex-col gap-4">
            <CardTitle>Printer thermal (perangkat ini)</CardTitle>
            <SelectField label="Cara cetak" value={printer.kind} onChange={(e) => printer.setKind(e.target.value as 'bluetooth' | 'browser')}>
              <option value="bluetooth">Bluetooth (ESC/POS, 58mm)</option>
              <option value="browser">Dialog cetak browser (USB atau printer sistem)</option>
            </SelectField>
            <Switch label="Cetak otomatis setelah bayar" checked={printer.autoPrint} onChange={printer.setAutoPrint} />
            <div className="flex flex-wrap gap-2">
              {printer.kind === 'bluetooth' && (
                <Button variant="secondary" onClick={() => printer.connect().then(() => setMsg({ ok: true, text: 'Printer tersambung.' })).catch((e) => setMsg({ ok: false, text: errorMessage(e) }))}>
                  {printer.connectedName ? `Tersambung: ${printer.connectedName}` : 'Cari printer'}
                </Button>
              )}
              <Button variant="secondary" onClick={testPrint}>
                Tes cetak
              </Button>
            </div>
            <p className="m-0 text-[13px] text-ink-muted">Bluetooth butuh Chrome di Android atau laptop. iPhone/iPad belum mendukung, pakai dialog cetak browser.</p>
          </Card>
        </div>
        <div className="flex-none lg:sticky lg:top-6">
          <ReceiptPreview lines={preview} label="Pratinjau 58mm" />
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
