import { useState } from 'react'
import { Button, Dialog, Icon, TextField } from '../../components/ui'
import { usePrintReceipt } from '../../hooks/usePrintReceipt'
import { useTaxStore } from '../../stores/tax-store'
import { calculateTotalsWithTaxes } from '@/domain/usecases/calculate-totals'
import { buildBillTicket, type BillTicketInput } from '@/domain/receipt'
import type { Bill } from '@/domain/entities/bill'
import { orderTypeLabel } from '@/domain/entities/order'
import type { ReceiptSettings } from '@/domain/entities/receipt-settings'
import { formatRupiah } from '@/core/lib/money'
import { clock } from '@/core/lib/date'

const isToday = (iso: string) => new Date(iso).toDateString() === new Date().toDateString()
const openedText = (iso: string) =>
  isToday(iso) ? clock(new Date(iso)) : `${new Date(iso).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })} ${clock(new Date(iso))}`

/** Daftar bill yang belum dibayar, di dalam dialog transaksi tersimpan. */
export function BillList({
  bills,
  settings,
  onOpen,
  onCancel,
}: {
  bills: Bill[]
  settings: ReceiptSettings
  onOpen: (bill: Bill) => void
  onCancel: (bill: Bill) => void
}) {
  const taxRules = useTaxStore((s) => s.rules)
  return bills.map((b) => {
    const qty = b.lines.reduce((s, l) => s + l.qty, 0)
    const total = calculateTotalsWithTaxes(b.lines, settings.roundTo100, b.orderType, b.orderDiscount, taxRules).total
    return (
      <div key={b.id} className="flex items-center justify-between gap-3 rounded-card border border-line bg-card p-3.5">
        <div className="min-w-0 space-y-0.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="truncate text-[15px] font-extrabold text-ink">{b.customerName}</span>
            <span className="rounded-badge bg-warning-soft px-1.5 py-0.5 text-[10px] font-extrabold text-warning">BELUM DIBAYAR</span>
          </div>
          <div className="text-xs text-ink-muted">
            {orderTypeLabel[b.orderType]}
            {b.table ? ` · Meja ${b.table}` : ''} · {qty} item · dibuka {openedText(b.openedAt)}
          </div>
          <div className="text-xs font-extrabold text-brand">{formatRupiah(total)}</div>
        </div>
        <div className="flex flex-none items-center gap-1.5">
          <Button size="sm" onClick={() => onOpen(b)}>
            Buka
          </Button>
          <button
            type="button"
            aria-label={`Batalkan bill ${b.customerName}`}
            onClick={() => onCancel(b)}
            className="flex size-11 cursor-pointer items-center justify-center rounded-control border border-line bg-card text-ink-muted active:bg-danger-soft active:text-danger"
          >
            <Icon name="trash" size={16} />
          </button>
        </div>
      </div>
    )
  })
}

export function CancelBillDialog({ bill, onClose, onConfirm }: { bill: Bill | null; onClose: () => void; onConfirm: (bill: Bill, reason: string) => void }) {
  return (
    <Dialog
      open={!!bill}
      onClose={onClose}
      title="Batalkan bill?"
      description={bill ? `Bill "${bill.customerName}" ditutup tanpa pembayaran dan tidak masuk omzet. Tindakan ini tidak bisa dibatalkan.` : undefined}
      className="max-w-[420px]"
    >
      {bill && <CancelBillForm onClose={onClose} onConfirm={(reason) => onConfirm(bill, reason)} />}
    </Dialog>
  )
}

function CancelBillForm({ onClose, onConfirm }: { onClose: () => void; onConfirm: (reason: string) => void }) {
  const [reason, setReason] = useState('')
  const clean = reason.trim()
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        if (clean) onConfirm(clean)
      }}
    >
      <TextField label="Alasan" placeholder="Mis. tamu batal pesan" value={reason} maxLength={120} onChange={(e) => setReason(e.target.value)} />
      <div className="flex gap-2">
        <Button variant="secondary" size="lg" className="flex-1" onClick={onClose}>
          Kembali
        </Button>
        <Button type="submit" variant="danger" size="lg" className="flex-1" disabled={!clean}>
          Batalkan bill
        </Button>
      </div>
    </form>
  )
}

/** Setelah bill disimpan: cetak hanya item yang baru, supaya dapur tidak membuat pesanan lama dua kali. */
export function BillSavedDialog({ ticket, onClose }: { ticket: BillTicketInput | null; onClose: () => void }) {
  return (
    <Dialog
      open={!!ticket}
      onClose={onClose}
      title={ticket?.addition ? 'Tambahan tersimpan' : 'Bill dibuka'}
      description={ticket ? `Bill "${ticket.customerName}" belum dibayar. Buka lagi dari ikon struk di atas untuk menambah pesanan atau membayar.` : undefined}
      className="max-w-[420px]"
    >
      {ticket && <BillSavedBody ticket={ticket} onClose={onClose} />}
    </Dialog>
  )
}

function BillSavedBody({ ticket, onClose }: { ticket: BillTicketInput; onClose: () => void }) {
  const printer = usePrintReceipt()
  const [state, setState] = useState<{ count: number; error?: string }>({ count: 0 })
  const print = async () => {
    const res = await printer.print(buildBillTicket(ticket))
    if (res.status === 'ok') setState((s) => ({ count: s.count + 1 }))
    else if (res.status === 'failed') setState((s) => ({ count: s.count, error: res.message }))
  }
  return (
    <>
      <ul className="m-0 flex max-h-[30dvh] list-none flex-col gap-1 overflow-y-auto p-0 text-sm">
        {ticket.lines.map((l) => (
          <li key={l.id}>
            <strong>{l.qty}×</strong> {l.name}
          </li>
        ))}
      </ul>
      {(state.error || state.count > 0) && (
        <p role="status" className={`m-0 text-[13px] font-semibold ${state.error ? 'text-warning' : 'text-ink-soft'}`}>
          {state.error ? `Pesanan gagal dicetak. ${state.error}` : `Pesanan sudah dikirim ke printer · dicetak ${state.count}x`}
        </p>
      )}
      <div className="flex gap-2">
        <Button variant="secondary" size="lg" className="flex-1" loading={printer.printing} onClick={() => void print()}>
          Cetak pesanan
        </Button>
        <Button size="lg" className="flex-1" onClick={onClose}>
          Selesai
        </Button>
      </div>
    </>
  )
}
