import { useMemo, useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { Button, Card, CardTitle, Icon, InsetCard, MoneyField, MoneyKeypad, Switch, TextField } from '../../components/ui'
import { ReceiptPreview } from '../receipt/ReceiptPreview'
import { ErrorBox } from '../auth/LoginPage'
import { useCartStore } from '../../stores/cart-store'
import { useBillsStore } from '../../stores/bills-store'
import { useCashierStore } from '../../stores/cashier-store'
import { useSessionStore } from '../../stores/session-store'
import { usePrinterStore } from '../../stores/printer-store'
import { useSyncStore } from '../../stores/sync-store'
import { useTaxStore } from '../../stores/tax-store'
import { container } from '@/di/container'
import { calculateTotalsWithTaxes, lineDiscount, lineTotal } from '@/domain/usecases/calculate-totals'
import { checkPayment, quickCashOptions } from '@/domain/usecases/payment'
import { payOrder } from '@/domain/usecases/pay-order'
import { defaultMemberSettings, maxRedeemable } from '@/domain/entities/member'
import { buildKitchenTicket, buildReceipt } from '@/domain/receipt'
import { channelLabel, orderTypeLabel, paymentMethodLabel, type PaidOrder, type PaymentMethod } from '@/domain/entities/order'
import { defaultReceiptSettings } from '@/domain/entities/receipt-settings'
import { defaultOutletProfile } from '@/domain/entities/outlet-profile'
import { defaultPaymentSettings, directMethods, edcReference } from '@/domain/entities/payment-settings'
import { formatPlain, formatRupiah } from '@/core/lib/money'
import { errorMessage, isAppError } from '@/core/lib/result'
import { cn } from '@/core/lib/cn'
import { usePrintReceipt } from '../../hooks/usePrintReceipt'
import { useNumpadKeys } from '../../hooks/useNumpadKeys'
import { useCartBill } from '../../hooks/useCartBill'
import { useKasirTouchMode } from '../../hooks/useKasirTouchMode'

const methodInfo: Record<Exclude<PaymentMethod, 'ojol'>, { label: string; sub: string }> = {
  cash: { label: 'Tunai', sub: 'Hitung kembalian' },
  qris: { label: 'QRIS statis', sub: 'Dicek manual' },
  edc: { label: 'Kartu (EDC)', sub: 'Mesin terpisah' },
}
/** Pesanan ojol dibayar lewat aplikasi mitra. */
const ojolMethods: Array<{ id: PaymentMethod; label: string; sub: string }> = [{ id: 'ojol', label: 'Ojol', sub: 'Dibayar lewat aplikasi' }]

/** Pembayaran: tulis lokal dulu (atomik), tampilkan detail pesanan (cetak di sana), lalu sinkron saat online. */
export function PaymentPage() {
  useKasirTouchMode()
  const navigate = useNavigate()
  const c = container()
  const settings = useLiveQuery(() => c.catalog.receiptSettings(), []) ?? defaultReceiptSettings
  const memberSettings = useLiveQuery(() => c.members.settings(), []) ?? defaultMemberSettings
  const members = useLiveQuery(() => c.members.list(), []) ?? []
  const outlet = useLiveQuery(() => c.catalog.outletProfile(), []) ?? defaultOutletProfile()
  const cart = useCartStore()
  const [notice, setNotice] = useState<string | null>(null)
  useCartBill(setNotice)
  const taxRules = useTaxStore((s) => s.rules)
  const { cashier, shiftId } = useCashierStore()
  const device = useSessionStore((s) => s.device)
  const printer = usePrinterStore()
  const online = cart.orderType === 'online'
  const payment = useLiveQuery(() => c.catalog.paymentSettings(), []) ?? defaultPaymentSettings
  // Metode yang tampil mengikuti pengaturan Metode bayar di dashboard. Tunai selalu ada.
  const methods = directMethods(payment).map((id) => ({ id, ...methodInfo[id as keyof typeof methodInfo] }))
  const [chosenMethod, setMethod] = useState<PaymentMethod>('cash')
  const method: PaymentMethod = online ? 'ojol' : methods.some((m) => m.id === chosenMethod) ? chosenMethod : 'cash'
  const methodList = online ? ojolMethods : methods
  const [edcBank, setEdcBank] = useState<string | null>(null)
  const bank = edcBank && payment.edcBanks.includes(edcBank) ? edcBank : null
  // null = belum diubah kasir: ikut total (uang pas).
  const [receivedInput, setReceived] = useState<number | null>(null)
  // true = ketukan keypad berikutnya mengganti angka (setelah uang pas / uang cepat), bukan menyambung.
  const [freshEntry, setFreshEntry] = useState(true)
  const [reference, setReference] = useState('')
  // null = tidak menukar poin. Angka dibatasi lagi saat hitung karena saldo dan aturan bisa berubah.
  const [redeemInput, setRedeemInput] = useState<number | null>(null)
  const [paying, setPaying] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [paid, setPaid] = useState<PaidOrder | null>(null)
  const [printState, setPrintState] = useState<{ ok: boolean; count: number; message?: string }>({ ok: true, count: 0 })

  // Cetak pesanan (dapur/bar) opsional dan terpisah dari status struk.
  const ticket = usePrintReceipt()
  const [ticketState, setTicketState] = useState<{ count: number; error?: string }>({ count: 0 })

  const totalsFor = (pointsCut: number) => calculateTotalsWithTaxes(cart.lines, settings.roundTo100, cart.orderType, cart.orderDiscount, taxRules, pointsCut)
  const memberPoints = members.find((m) => m.id === cart.member?.id)?.points ?? 0
  const canRedeem = !!cart.member && !online && memberSettings.pointsOn && memberSettings.redeemOn
  const maxPoints = canRedeem ? maxRedeemable(memberPoints, totalsFor(0).subtotal, memberSettings) : 0
  const redeemPoints = Math.min(redeemInput ?? 0, maxPoints)
  const totals = totalsFor(redeemPoints * memberSettings.pointValue)
  const received = receivedInput ?? totals.total
  const check = checkPayment(method, totals.total, received)
  const quick = useMemo(() => quickCashOptions(totals.total), [totals.total])
  const typeDigits = (d: string) => {
    const base = freshEntry ? '' : String(receivedInput ?? '')
    const next = parseInt((base + d).replace(/^0+/, '') || '0', 10)
    setFreshEntry(false)
    if (next <= 100_000_000) setReceived(next)
  }
  const backspace = () => {
    setFreshEntry(false)
    setReceived(Math.floor((freshEntry ? 0 : (receivedInput ?? 0)) / 10))
  }
  // Tanpa Enter: pembayaran tetap harus lewat tombol Bayar.
  useNumpadKeys({ onDigit: typeDigits, onBackspace: backspace }, !paid && method === 'cash')
  // Total berubah: uang diterima kembali ikut total supaya kembalian tidak salah.
  const changeRedeem = (n: number | null) => {
    setRedeemInput(n)
    setReceived(null)
    setFreshEntry(true)
  }
  const pickQuick = (v: number) => {
    setReceived(v)
    setFreshEntry(true)
  }
  const receipt = useMemo(() => (paid ? buildReceipt(paid, settings, outlet) : []), [paid, settings, outlet])

  if (!paid && cart.lines.length === 0) return <Navigate to="/kasir" replace state={notice ? { notice } : undefined} />

  const doPrint = async (order: PaidOrder) => {
    try {
      await printer.print(buildReceipt(order, settings, outlet))
      setPrintState((p) => ({ ok: true, count: p.count + 1 }))
    } catch (e) {
      if (isAppError(e) && e.code === 'PICKER_CANCELLED') return
      // Transaksi tetap sah walau printer gagal.
      setPrintState((p) => ({ ok: false, count: p.count, message: errorMessage(e) }))
    }
  }

  const printTicket = async (order: PaidOrder) => {
    const res = await ticket.print(buildKitchenTicket(order))
    if (res.status === 'ok') setTicketState((t) => ({ count: t.count + 1 }))
    else if (res.status === 'failed') setTicketState((t) => ({ count: t.count, error: res.message }))
  }

  const pay = async () => {
    if (!cashier || !shiftId || !device) return
    setPaying(true)
    setError(null)
    try {
      const order = await payOrder(c.orders, {
        lines: cart.lines,
        orderDiscount: cart.orderDiscount,
        member: cart.member,
        memberSettings,
        memberPointsBefore: cart.member ? ((await c.members.list()).find((m) => m.id === cart.member!.id)?.points ?? 0) : undefined,
        redeemPoints,
        orderType: cart.orderType,
        channel: cart.channel,
        table: cart.table?.trim() || null,
        method,
        received: method === 'cash' ? received : totals.total,
        reference: method === 'cash' ? null : method === 'edc' ? edcReference(bank, reference) : reference,
        settings,
        taxRules,
        device,
        shiftId,
        employee: cashier,
        startedAt: cart.startedAt ?? new Date().toISOString(),
        savedOrderId: cart.savedOrderId,
        // Termasuk baris yang dihapus kasir sebelum bayar, supaya bill tertutup seluruhnya.
        bill: cart.bill && { id: cart.bill.id, lineIds: [...new Set([...cart.bill.lines, ...cart.lines].map((l) => l.id))] },
      })
      setPaid(order)
      cart.clear()
      if (order.bill) useBillsStore.getState().settle(order.bill.id)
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
      <div className="flex min-h-dvh flex-wrap items-start justify-center gap-8 bg-page px-5 py-8 lg:items-center">
        <section className="flex max-w-[480px] min-w-0 flex-[1_1_380px] flex-col gap-5">
          <span className="flex size-16 items-center justify-center rounded-full bg-brand-soft text-brand">
            <Icon name="check" size={32} strokeWidth={2.4} />
          </span>
          <div className="flex flex-col gap-1.5">
            <h1 className="m-0 text-[30px] font-extrabold tracking-tight">Detail pesanan</h1>
            <p className="m-0 text-base text-ink-soft">
              Lunas · {paymentMethodLabel[p.method]} {formatRupiah(p.received ?? p.amount)}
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
                  : `${printer.kind === 'browser' ? 'Jendela cetak' : (printer.connectedName ?? (printer.kind === 'windows' ? 'Printer Windows' : 'Printer Bluetooth'))} · dicetak ${printState.count}x`}
              </span>
            </div>
          </div>
          {(ticketState.error || ticketState.count > 0) && (
            <p className={cn('m-0 text-[13px] font-semibold', ticketState.error ? 'text-warning' : 'text-ink-soft')} role="status">
              {ticketState.error ? `Pesanan gagal dicetak. ${ticketState.error}` : `Pesanan sudah dikirim ke printer · dicetak ${ticketState.count}x`}
            </p>
          )}
          <div className="flex flex-wrap gap-2.5">
            <Button variant="secondary" size="lg" className="flex-[1_1_160px]" onClick={() => void doPrint(paid)}>
              {printState.count ? 'Cetak ulang struk' : 'Cetak struk'}
            </Button>
            <Button variant="secondary" size="lg" className="flex-[1_1_160px]" loading={ticket.printing} onClick={() => void printTicket(paid)}>
              Cetak pesanan
            </Button>
            <Button size="lg" className="flex-[1_1_100%]" onClick={() => navigate('/kasir', { replace: true })}>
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
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-card px-4 py-2.5 pt-[max(10px,env(safe-area-inset-top))] md:px-5">
        <Link to="/kasir" className="inline-flex h-12 items-center gap-2 rounded-control border border-line px-4 text-[15px] font-bold text-ink no-underline select-none active:bg-sunken">
          <Icon name="back" size={18} /> Kembali ke pesanan
        </Link>
        <span className="text-sm text-ink-muted">
          {cart.channel ? channelLabel[cart.channel] : orderTypeLabel[cart.orderType]}{cart.table ? ` · Meja ${cart.table}` : ''}{cart.bill ? ` · Bill ${cart.bill.customerName}` : ''}{cart.member ? ` · Member ${cart.member.name}` : ''} · {cashier?.name}
        </span>
      </header>
      <div className="flex flex-1 flex-wrap items-start gap-4 p-4 md:gap-5 md:p-5">
        <Card className="flex min-w-0 flex-[1_1_300px] flex-col gap-2.5 text-sm">
          <CardTitle className="mb-1.5">Ringkasan</CardTitle>
          {notice && (
            <InsetCard className="text-sm font-semibold text-warning" role="status">
              {notice}. Periksa lagi total tagihannya.
            </InsetCard>
          )}
          {cart.lines.map((l) => (
            <div key={l.id} className="flex justify-between gap-3">
              <span>
                {l.qty}× {l.name}
                {l.addons.length ? <span className="text-ink-muted"> + {l.addons.map((a) => a.name).join(', ')}</span> : null}
                {lineDiscount(l) > 0 && <span className="block text-[13px] font-semibold text-success">Diskon {l.discount?.name} −{formatRupiah(lineDiscount(l))}</span>}
              </span>
              <span className="font-semibold">{formatRupiah(lineTotal(l))}</span>
            </div>
          ))}
          <div className="my-1.5 h-px bg-line-soft" />
          <SumRow label="Subtotal" value={totals.subtotal + totals.discount + (totals.pointsDiscount ?? 0)} />
          {totals.discount > 0 && (
            <div className="flex justify-between font-semibold text-success">
              <span>Diskon {cart.orderDiscount?.name}</span>
              <span>−{formatRupiah(totals.discount)}</span>
            </div>
          )}
          {!!totals.pointsDiscount && (
            <div className="flex justify-between font-semibold text-success">
              <span>Tukar {formatPlain(redeemPoints)} poin</span>
              <span>−{formatRupiah(totals.pointsDiscount)}</span>
            </div>
          )}
          {online ? (
            <div className="flex justify-between text-xs text-ink-muted italic">
              <span>Pajak &amp; layanan</span>
              <span>Bebas pajak (Ojek online)</span>
            </div>
          ) : (
            totals.taxBreakdown.map((tb) =>
              tb.included ? (
                <div key={tb.taxId} className="flex justify-between text-xs text-ink-muted">
                  <span>
                    {tb.name} {tb.pct}% (termasuk)
                  </span>
                  <span>{formatRupiah(tb.amount)}</span>
                </div>
              ) : (
                <SumRow key={tb.taxId} label={`${tb.name} ${tb.pct}%`} value={tb.amount} />
              ),
            )
          )}
          {totals.rounding !== 0 && <SumRow label="Pembulatan" value={totals.rounding} />}
          <div className="flex items-baseline justify-between pt-2">
            <span className="text-base font-bold">Total tagihan</span>
            <span className="text-[30px] font-extrabold tracking-tight">{formatRupiah(totals.total)}</span>
          </div>
          {canRedeem && (
            <InsetCard className="mt-1.5 flex flex-col gap-2.5">
              {maxPoints > 0 ? (
                <Switch
                  label="Tukar poin"
                  hint={`${cart.member!.name} punya ${formatPlain(memberPoints)} poin. Bisa ditukar ${formatPlain(maxPoints)} poin = ${formatRupiah(maxPoints * memberSettings.pointValue)}.`}
                  checked={redeemInput !== null}
                  onChange={(on) => changeRedeem(on ? maxPoints : null)}
                />
              ) : (
                <span className="text-[13px] text-ink-soft">{cart.member!.name} punya {formatPlain(memberPoints)} poin, belum ada yang bisa ditukar untuk pesanan ini.</span>
              )}
              {maxPoints > 0 && redeemInput !== null && (
                <TextField
                  label="Poin yang ditukar"
                  inputMode="numeric"
                  value={String(redeemPoints)}
                  hint={`1 poin = ${formatRupiah(memberSettings.pointValue)}`}
                  onChange={(e) => changeRedeem(Math.min(maxPoints, Number(e.target.value.replace(/\D/g, '')) || 0))}
                />
              )}
            </InsetCard>
          )}
        </Card>

        <Card className="flex min-w-0 flex-[2_1_440px] flex-col gap-4">
          <CardTitle>Metode bayar</CardTitle>
          <div className={cn('grid gap-2.5', methodList.length === 1 ? 'grid-cols-1' : methodList.length === 2 ? 'grid-cols-2' : 'grid-cols-3')} role="radiogroup" aria-label="Metode bayar">
            {methodList.map((m) => (
              <button
                key={m.id}
                type="button"
                role="radio"
                aria-checked={method === m.id}
                onClick={() => setMethod(m.id)}
                className={cn(
                  'flex h-[72px] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-control border-2 text-base font-extrabold text-ink transition-transform select-none active:scale-[0.98]',
                  method === m.id ? 'border-brand bg-brand-soft' : 'border-line bg-card active:bg-sunken',
                )}
              >
                {m.label}
                <span className="text-xs font-medium text-ink-muted">{m.sub}</span>
              </button>
            ))}
          </div>
          {(method === 'qris' || method === 'edc') && (
            <InsetCard className="flex items-center gap-2 px-3 py-2.5 text-[13px] text-ink-soft">
            <Icon name="info" size={16} /> QRIS dan EDC dicatat manual oleh kasir. Belum terhubung payment gateway.
          </InsetCard>
          )}

          {method === 'cash' && (
            <>
              <MoneyField
                large
                label="Uang diterima"
                hint="Ketuk keypad, pakai numpad, atau pilih uang cepat."
                inputMode="none"
                value={received}
                onValueChange={(v) => {
                  setReceived(v)
                  setFreshEntry(false)
                }}
              />
              <div className={cn('flex items-center justify-between rounded-control px-[18px] py-4', check.ok ? 'bg-brand-soft text-brand-hover' : 'bg-danger-soft text-danger')} role="status">
                <span className="text-[15px] font-bold">{check.ok ? 'Kembalian' : 'Uang kurang'}</span>
                <span className="text-[28px] font-extrabold">{formatRupiah(check.ok ? check.change : check.shortBy)}</span>
              </div>
              <MoneyKeypad
                onDigits={typeDigits}
                onBackspace={backspace}
                side={quick.map((v, i) => (
                  <Button key={v} variant="soft" className="h-full min-h-14 px-2 text-base" aria-pressed={received === v} onClick={() => pickQuick(v)}>
                    {i === 0 ? 'Uang pas' : formatPlain(v)}
                  </Button>
                ))}
              />
            </>
          )}
          {method === 'qris' && (
            <>
              <InsetCard className="flex flex-wrap items-center gap-4">
                <div className="flex size-24 items-center justify-center rounded-[8px] border border-line bg-card p-1 text-center text-xs font-bold text-ink-muted">{payment.qrisLabel || 'QRIS statis kafe'}</div>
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
              {payment.edcBanks.length > 0 && (
                <div className="flex flex-col gap-1.5">
                  <span className="text-sm font-semibold">Mesin EDC</span>
                  <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Mesin EDC">
                    {payment.edcBanks.map((b) => (
                      <button
                        key={b}
                        type="button"
                        role="radio"
                        aria-checked={bank === b}
                        onClick={() => setEdcBank(bank === b ? null : b)}
                        className={cn(
                          'h-12 min-w-[88px] cursor-pointer rounded-control border-2 px-4 text-[15px] font-extrabold select-none active:scale-[0.98]',
                          bank === b ? 'border-brand bg-brand-soft text-ink' : 'border-line bg-card text-ink active:bg-sunken',
                        )}
                      >
                        {b}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <TextField label="Kode approval EDC" placeholder="6 digit" value={reference} onChange={(e) => setReference(e.target.value)} maxLength={40} />
            </>
          )}

          {error && <ErrorBox text={error} />}
          <p className="m-0 text-[13px] text-ink-muted">{printer.autoPrint ? 'Transaksi disimpan di perangkat dulu, struk langsung dicetak, lalu dikirim ke server saat online.' : 'Transaksi disimpan di perangkat dulu lalu dikirim ke server saat online. Cetak dari detail pesanan setelah bayar.'}</p>
          {/* Tombol bayar menempel di bawah layar saat halaman digulir (tablet landscape pendek / portrait). */}
          <div className="sticky bottom-0 z-10 -mx-6 -mb-6 rounded-b-card border-t border-line-soft bg-card px-6 pt-3 pb-[max(24px,env(safe-area-inset-bottom))]">
            <Button size="xl" block disabled={!check.ok} loading={paying} onClick={pay}>
              {method === 'cash' ? (printer.autoPrint ? 'Bayar dan cetak struk' : 'Bayar') : printer.autoPrint ? 'Konfirmasi lunas dan cetak' : 'Konfirmasi lunas'}
            </Button>
          </div>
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
