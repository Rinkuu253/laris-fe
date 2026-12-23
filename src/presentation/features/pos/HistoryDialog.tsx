import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Button, Dialog, Icon } from '../../components/ui'
import { usePrintReceipt } from '../../hooks/usePrintReceipt'
import { container } from '@/di/container'
import { buildReceipt } from '@/domain/receipt'
import { lineTotal } from '@/domain/usecases/calculate-totals'
import { orderTypeLabel, paymentMethodLabel, type PaidOrder } from '@/domain/entities/order'
import type { ReceiptSettings } from '@/domain/entities/receipt-settings'
import type { OutletProfile } from '@/domain/entities/outlet-profile'
import { formatRupiah } from '@/core/lib/money'
import { clock, longDate } from '@/core/lib/date'

interface Props {
  open: boolean
  settings: ReceiptSettings
  outlet: OutletProfile
  onClose: () => void
  onToast: (msg: string) => void
}

/**
 * Pop-up Riwayat Transaksi (2 langkah):
 * 1. Daftar transaksi yang sudah dibayar (dari IndexedDB perangkat ini)
 * 2. Detail pesanan lengkap + tombol "Cetak struk lagi"
 */
export function HistoryDialog({ open, settings, outlet, onClose, onToast }: Props) {
  const [selected, setSelected] = useState<PaidOrder | null>(null)
  const { print, printing } = usePrintReceipt()
  const orders = useLiveQuery(() => (open ? container().orders.recent(50) : Promise.resolve([])), [open]) ?? []

  const handleClose = () => {
    setSelected(null)
    onClose()
  }

  const reprint = async (order: PaidOrder) => {
    const res = await print(buildReceipt(order, settings, outlet))
    if (res.status === 'ok') onToast(`Struk ${order.number} dikirim ke printer`)
    else if (res.status === 'failed') onToast(`Gagal cetak: ${res.message}`)
  }

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      title={selected ? `Detail ${selected.number}` : 'Riwayat transaksi'}
      description={
        selected
          ? `${longDate(new Date(selected.paidAt))} · ${clock(new Date(selected.paidAt))} · Kasir ${selected.employeeName}`
          : 'Daftar transaksi yang sudah dibayar. Ketuk untuk melihat detail pesanan.'
      }
      className="max-w-[520px]"
    >
      {!selected ? (
        <div className="scroll-touch flex max-h-[min(58dvh,380px)] flex-col gap-2">
          {orders.length === 0 ? (
            <p className="m-0 py-8 text-center text-sm text-ink-muted">Belum ada transaksi lunas di perangkat ini.</p>
          ) : (
            orders.map((o) => {
              const qty = o.lines.reduce((s, l) => s + l.qty, 0)
              const method = o.payments[0] ? paymentMethodLabel[o.payments[0].method] : 'Lunas'
              return (
                <button
                  key={o.id}
                  type="button"
                  onClick={() => setSelected(o)}
                  className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-card border border-line bg-card p-3.5 text-left transition hover:border-brand hover:bg-brand-soft/30 active:bg-sunken"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-sm font-extrabold text-ink">{o.number}</span>
                      <span className="rounded-badge bg-success-soft px-2 py-0.5 text-[11px] font-bold text-success">
                        Lunas · {method}
                      </span>
                      {o.member && (
                        <span className="rounded-badge bg-core-soft px-1.5 py-0.5 text-[10px] font-bold text-core">
                          ★ {o.member.name}
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-ink-muted">
                      {clock(new Date(o.paidAt))} · {orderTypeLabel[o.orderType]}
                      {o.table ? ` · Meja ${o.table}` : ''} · {qty} item
                    </div>
                  </div>
                  <div className="flex flex-none items-center gap-1.5">
                    <span className="text-sm font-extrabold text-ink">{formatRupiah(o.total)}</span>
                    <Icon name="chevronRight" size={16} className="text-ink-muted" />
                  </div>
                </button>
              )
            })
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-3.5">
          <div className="scroll-touch flex max-h-[min(54dvh,350px)] flex-col gap-3 pr-0.5">
            <div className="flex flex-wrap items-center gap-2 rounded-control bg-page p-3 text-xs">
              <span className="rounded-badge bg-success-soft px-2 py-0.5 font-bold text-success">
                Lunas ({selected.payments.map((p) => paymentMethodLabel[p.method]).join(', ')})
              </span>
              <span className="rounded-badge border border-line bg-card px-2 py-0.5 font-semibold text-ink">
                {orderTypeLabel[selected.orderType]}
                {selected.table ? ` · Meja ${selected.table}` : ''}
              </span>
              {selected.member && (
                <span className="rounded-badge bg-core-soft px-2 py-0.5 font-bold text-core">
                  ★ {selected.member.name}
                </span>
              )}
            </div>

            <div className="divide-y divide-line-soft rounded-control border border-line bg-card">
              {selected.lines.map((l) => (
                <div key={l.id} className="flex items-start justify-between gap-3 px-3.5 py-2.5 text-xs">
                  <div className="min-w-0 space-y-0.5">
                    <div className="font-bold text-ink">{l.name}</div>
                    <div className="text-ink-muted">
                      {l.qty} × {formatRupiah(l.unitPrice)}
                    </div>
                    {l.addons.length > 0 && (
                      <div className="text-[11px] text-ink-soft">
                        {l.addons.map((a) => `+ ${a.name}${a.price ? ` (${formatRupiah(a.price)})` : ''}`).join(', ')}
                      </div>
                    )}
                    {l.note && <div className="text-[11px] italic text-ink-soft">“{l.note}”</div>}
                  </div>
                  <div className="flex-none font-bold text-ink">{formatRupiah(lineTotal(l))}</div>
                </div>
              ))}
            </div>

            <div className="space-y-1.5 rounded-control bg-page p-3.5 text-xs">
              <div className="flex justify-between text-ink-soft">
                <span>Subtotal</span>
                <span className="font-semibold">{formatRupiah(selected.subtotal + selected.discount + (selected.pointsDiscount ?? 0))}</span>
              </div>
              {selected.discount > 0 && (
                <div className="flex justify-between font-semibold text-success">
                  <span>Diskon {selected.orderDiscount?.name ?? ''}</span>
                  <span>−{formatRupiah(selected.discount)}</span>
                </div>
              )}
              {!!selected.pointsDiscount && (
                <div className="flex justify-between font-semibold text-success">
                  <span>Tukar {selected.pointsRedeemed?.toLocaleString('id-ID')} poin</span>
                  <span>−{formatRupiah(selected.pointsDiscount)}</span>
                </div>
              )}
              {selected.serviceCharge > 0 && (
                <div className="flex justify-between text-ink-soft">
                  <span>Service charge</span>
                  <span className="font-semibold">{formatRupiah(selected.serviceCharge)}</span>
                </div>
              )}
              {selected.tax > 0 && !selected.taxIncluded && (
                <div className="flex justify-between text-ink-soft">
                  <span>Pajak</span>
                  <span className="font-semibold">{formatRupiah(selected.tax)}</span>
                </div>
              )}
              {selected.rounding !== 0 && (
                <div className="flex justify-between text-ink-soft">
                  <span>Pembulatan</span>
                  <span className="font-semibold">{formatRupiah(selected.rounding)}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-line pt-1.5 text-sm font-extrabold text-ink">
                <span>Total bayar</span>
                <span>{formatRupiah(selected.total)}</span>
              </div>
            </div>
          </div>

          <div className="flex gap-2 border-t border-line-soft pt-2">
            <Button variant="secondary" size="lg" className="flex-1" onClick={() => setSelected(null)}>
              Kembali
            </Button>
            <Button size="lg" className="flex-[2]" loading={printing} onClick={() => void reprint(selected)}>
              <Icon name="printer" size={16} /> Cetak struk lagi
            </Button>
          </div>
        </div>
      )}
    </Dialog>
  )
}
