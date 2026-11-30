import { useMemo, useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { Button, Card, CardTitle, Icon, InsetCard, MoneyField, TextField } from '../../components/ui'
import { ReceiptPreview } from '../receipt/ReceiptPreview'
import { ErrorBox } from '../auth/LoginPage'
import { useCartStore } from '../../stores/cart-store'
import { useCashierStore } from '../../stores/cashier-store'
import { useSessionStore } from '../../stores/session-store'
import { usePrinterStore } from '../../stores/printer-store'
import { useSyncStore } from '../../stores/sync-store'
import { container } from '@/di/container'
import { calculateTotals, lineTotal } from '@/domain/usecases/calculate-totals'
import { checkPayment, quickCashOptions } from '@/domain/usecases/payment'
import { payOrder } from '@/domain/usecases/pay-order'
import { buildReceipt } from '@/domain/usecases/build-receipt'
import { channelLabel, orderTypeLabel, paymentMethodLabel, type PaidOrder, type PaymentMethod } from '@/domain/entities/order'
import { defaultReceiptSettings } from '@/domain/entities/receipt-settings'
import { formatPlain, formatRupiah } from '@/core/lib/money'
import { errorMessage } from '@/core/lib/result'
import { cn } from '@/core/lib/cn'

const methods: Array<{ id: PaymentMethod; label: string; sub: string }> = [
  { id: 'cash', label: 'Tunai', sub: 'Hitung kembalian' },
  { id: 'qris', label: 'QRIS statis', sub: 'Dicek manual' },
  { id: 'edc', label: 'Kartu (EDC)', sub: 'Mesin terpisah' },
]
/** Pesanan ojol dibayar lewat aplikasi mitra. */
const ojolMethods: typeof methods = [{ id: 'ojol', label: 'Ojol', sub: 'Dibayar lewat aplikasi' }]

/** Pembayaran: tulis lokal dulu (atomik), cetak struk, lalu sinkron saat online. */
export function PaymentPage() {
  const navigate = useNavigate()
  const c = container()
  const settings = useLiveQuery(() => c.catalog.receiptSettings(), []) ?? defaultReceiptSettings
  const cart = useCartStore()
  const { cashier, shiftId } = useCashierStore()
  const device = useSessionStore((s) => s.device)
  const printer = usePrinterStore()
  const online = cart.orderType === 'online'
  const [chosenMethod, setMethod] = useState<PaymentMethod>('cash')
  const method: PaymentMethod = online ? 'ojol' : chosenMethod
  const methodList = online ? ojolMethods : methods
  // null = belum diubah kasir: ikut total (uang pas).
  const [receivedInput, setReceived] = useState<number | null>(null)
  const [reference, setReference] = useState('')
  const [paying, setPaying] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [paid, setPaid] = useState<PaidOrder | null>(null)
  const [printState, setPrintState] = useState<{ ok: boolean; count: number; message?: string }>({ ok: true, count: 0 })

  const totals = calculateTotals(cart.lines, settings, cart.orderType)
  const received = receivedInput ?? totals.total
  const check = checkPayment(method, totals.total, received)
  const quick = useMemo(() => quickCashOptions(totals.total), [totals.total])
  const receipt = useMemo(() => (paid ? buildReceipt(paid, settings) : []), [paid, settings])

  if (!paid && cart.lines.length === 0) return <Navigate to="/kasir" replace />

  const doPrint = async (order: PaidOrder) => {
    try {
      await printer.print(buildReceipt(order, settings))
      setPrintState((p) => ({ ok: true, count: p.count + 1 }))
    } catch (e) {
      // Transaksi tetap sah walau printer gagal.
      setPrintState((p) => ({ ok: false, count: p.count, message: errorMessage(e) }))
    }
  }

  const pay = async () => {
    if (!cashier || !shiftId || !device) return
    setPaying(true)
    setError(null)
    try {
      const order = await payOrder(c.orders, {
        lines: cart.lines,
        orderType: cart.orderType,
        channel: cart.channel,
        table: cart.table,
        method,
        received: method === 'cash' ? received : totals.total,
        reference: method === 'cash' ? null : reference,
        settings,
        device,
        shiftId,
        employee: cashier,
        startedAt: cart.startedAt ?? new Date().toISOString(),
      })
      setPaid(order)
      cart.clear()
      void useSyncStore.getState().syncNow()
      if (printer.autoPrint) setTimeout(() => void doPrint(order), 50)
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setPaying(false)
    }
  }

  if (paid) {
    const p = paid.payments[0]
    return (
      <div className="flex min-h-dvh flex-wrap items-start justify-center gap-8 bg-page px-5 py-8">
        <section className="flex max-w-[480px] min-w-0 flex-[1_1_380px] flex-col gap-5">
          <span className="flex size-16 items-center justify-center rounded-full bg-brand-soft text-brand">
            <Icon name="check" size={32} strokeWidth={2.4} />
          </span>
          <div className="flex flex-col gap-1.5">
            <h1 className="m-0 text-[30px] font-extrabold tracking-tight">Lunas</h1>
            <p className="m-0 text-base text-ink-soft">
              {paymentMethodLabel[p.method]} {formatRupiah(p.received ?? p.amount)}
              {p.method === 'cash' ? ` · kembalian ${formatRupiah(p.change ?? 0)}` : ''}. Tersimpan di perangkat, menunggu sinkron.
            </p>
            <p className="m-0 font-mono text-sm text-ink-muted">{paid.number}</p>
          </div>
          <div className={cn('flex items-start gap-3 rounded-control p-4', printState.ok ? 'bg-brand-soft text-brand-hover' : 'bg-warning-soft text-warning')} role="status">
            <Icon name="printer" size={22} />
            <div className="flex flex-col gap-0.5">
              <strong className="text-[15px]">
                {!printState.ok ? 'Printer tidak merespons' : printState.count ? 'Struk sudah dikirim ke printer' : printer.autoPrint ? 'Mencetak struk…' : 'Struk siap dicetak'}
              </strong>
              <span className="text-[13px]">
                {!printState.ok
                  ? `Transaksi tetap sah. ${printState.message ?? ''} Nyalakan printer atau sambungkan ulang, lalu Cetak ulang.`
                  : `${printer.kind === 'bluetooth' ? (printer.connectedName ?? 'Printer Bluetooth') : 'Dialog cetak browser'} · dicetak ${printState.count}x`}
              </span>
            </div>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Button variant="secondary" size="lg" className="flex-[1_1_140px]" onClick={() => void doPrint(paid)}>
              {printState.count ? 'Cetak ulang' : 'Cetak struk'}
            </Button>
            <Button size="lg" className="flex-[2_1_200px]" onClick={() => navigate('/kasir', { replace: true })}>
              Transaksi baru
            </Button>
          </div>
        </section>
        <ReceiptPreview lines={receipt} />
      </div>
    )
  }

  return (
    <div className="flex min-h-dvh flex-col bg-page">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-card px-5 py-3">
        <Link to="/kasir" className="inline-flex h-10 items-center gap-2 rounded-control border border-line px-3.5 text-sm font-bold text-ink no-underline">
          <Icon name="back" size={16} /> Kembali ke pesanan
        </Link>
        <span className="text-sm text-ink-muted">
          {cart.channel ? channelLabel[cart.channel] : orderTypeLabel[cart.orderType]} · {cashier?.name}
        </span>
      </header>
      <div className="flex flex-1 flex-wrap items-start gap-6 p-5 md:p-6">
        <Card className="flex min-w-0 flex-[1_1_340px] flex-col gap-2.5 text-sm">
          <CardTitle className="mb-1.5">Ringkasan</CardTitle>
          {cart.lines.map((l) => (
            <div key={l.id} className="flex justify-between gap-3">
              <span>
                {l.qty}× {l.name}
                {l.addons.length ? <span className="text-ink-muted"> + {l.addons.map((a) => a.name).join(', ')}</span> : null}
              </span>
              <span className="font-semibold">{formatRupiah(lineTotal(l))}</span>
            </div>
          ))}
          <div className="my-1.5 h-px bg-line-soft" />
          <SumRow label="Subtotal" value={totals.subtotal} />
          {settings.serviceOn && !online && <SumRow label={`Service charge ${settings.servicePct}%`} value={totals.serviceCharge} />}
          {settings.taxOn && !settings.priceIncludesTax && <SumRow label={`${settings.taxType} ${settings.taxPct}%`} value={totals.tax} />}
          {totals.rounding !== 0 && <SumRow label="Pembulatan" value={totals.rounding} />}
          <div className="flex items-baseline justify-between pt-2">
            <span className="text-base font-bold">Total tagihan</span>
            <span className="text-[30px] font-extrabold tracking-tight">{formatRupiah(totals.total)}</span>
          </div>
        </Card>

        <Card className="flex min-w-0 flex-[2_1_480px] flex-col gap-5">
          <CardTitle>Metode bayar</CardTitle>
          <div className={cn('grid gap-2.5', online ? 'grid-cols-1' : 'grid-cols-3')} role="radiogroup" aria-label="Metode bayar">
            {methodList.map((m) => (
              <button
                key={m.id}
                type="button"
                role="radio"
                aria-checked={method === m.id}
                onClick={() => setMethod(m.id)}
                className={cn(
                  'flex h-[72px] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-control border-2 text-base font-extrabold text-ink',
                  method === m.id ? 'border-brand bg-brand-soft' : 'border-line bg-card',
                )}
              >
                {m.label}
                <span className="text-xs font-medium text-ink-muted">{m.sub}</span>
              </button>
            ))}
          </div>
          {!online && (
            <InsetCard className="flex items-center gap-2 px-3 py-2.5 text-[13px] text-ink-soft">
            <Icon name="info" size={16} /> QRIS dan EDC dicatat manual oleh kasir. Belum terhubung payment gateway.
          </InsetCard>
          )}

          {method === 'cash' && (
            <>
              <MoneyField large label="Uang diterima" value={received} onValueChange={setReceived} />
              <div className="grid grid-cols-4 gap-2">
                {quick.map((v, i) => (
                  <Button key={v} variant="soft" size="lg" className="px-2" onClick={() => setReceived(v)}>
                    {i === 0 ? 'Uang pas' : formatPlain(v)}
                  </Button>
                ))}
              </div>
              <div className={cn('flex items-center justify-between rounded-control px-[18px] py-4', check.ok ? 'bg-brand-soft text-brand-hover' : 'bg-danger-soft text-danger')} role="status">
                <span className="text-[15px] font-bold">{check.ok ? 'Kembalian' : 'Uang kurang'}</span>
                <span className="text-[28px] font-extrabold">{formatRupiah(check.ok ? check.change : check.shortBy)}</span>
              </div>
            </>
          )}
          {method === 'qris' && (
            <>
              <InsetCard className="flex flex-wrap items-center gap-4">
                <div className="flex size-24 items-center justify-center rounded-[8px] border border-line bg-card text-center text-xs font-bold text-ink-muted">QRIS statis kafe</div>
                <div className="flex flex-[1_1_200px] flex-col gap-1.5 text-sm leading-normal">
                  <strong>Minta pelanggan scan QRIS di meja kasir.</strong>
                  <span className="text-ink-soft">Cek notifikasi masuk {formatRupiah(totals.total)} di HP atau aplikasi bank, lalu tekan Konfirmasi.</span>
                </div>
              </InsetCard>
              <TextField label="Nomor referensi (opsional)" placeholder="4 digit terakhir referensi" value={reference} onChange={(e) => setReference(e.target.value)} maxLength={40} />
            </>
          )}
          {method === 'ojol' && (
            <>
              <InsetCard className="text-sm leading-normal">
                <strong>Pesanan {cart.channel ? channelLabel[cart.channel] : 'ojol'} sebesar {formatRupiah(totals.total)}.</strong>
                <span className="block text-ink-soft">Pembayaran diterima lewat aplikasi mitra. Cocokkan total dengan pesanan di aplikasi, lalu konfirmasi.</span>
              </InsetCard>
              <TextField label="ID pesanan ojol (opsional)" placeholder="Mis. GF-123456" value={reference} onChange={(e) => setReference(e.target.value)} maxLength={40} />
            </>
          )}
          {method === 'edc' && (
            <>
              <InsetCard className="text-sm leading-normal">
                <strong>Gesek atau tap kartu di mesin EDC sebesar {formatRupiah(totals.total)}.</strong>
                <span className="block text-ink-soft">Setelah mesin EDC mencetak slip berhasil, isi kode approval lalu konfirmasi.</span>
              </InsetCard>
              <TextField label="Kode approval EDC" placeholder="6 digit" value={reference} onChange={(e) => setReference(e.target.value)} maxLength={40} />
            </>
          )}

          {error && <ErrorBox text={error} />}
          <Button size="xl" block disabled={!check.ok} loading={paying} onClick={pay}>
            {method === 'cash' ? 'Bayar dan cetak struk' : 'Konfirmasi lunas dan cetak'}
          </Button>
          <p className="m-0 text-[13px] text-ink-muted">Transaksi disimpan di perangkat dulu, struk langsung dicetak, lalu dikirim ke server saat online.</p>
        </Card>
      </div>
    </div>
  )
}

function SumRow({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex justify-between">
      <span className="text-ink-soft">{label}</span>
      <span>{formatRupiah(value)}</span>
    </div>
  )
}
