import { useEffect, useRef, useState } from 'react'
import { Button, Dialog, Icon, TextField } from '../../components/ui'
import { BillList } from './BillDialogs'
import type { Bill } from '@/domain/entities/bill'
import type { SavedOrder } from '../../stores/saved-orders-store'
import { calculateTotalsWithTaxes } from '@/domain/usecases/calculate-totals'
import { useTaxStore } from '../../stores/tax-store'
import { useSyncStore } from '../../stores/sync-store'
import { orderTypeLabel } from '@/domain/entities/order'
import type { ReceiptSettings } from '@/domain/entities/receipt-settings'
import { formatRupiah } from '@/core/lib/money'
import { clock } from '@/core/lib/date'

export function SaveOrderDialog({
  open,
  asBill = false,
  defaultName,
  onClose,
  onConfirm,
}: {
  open: boolean
  /** true = buka open bill, bukan menahan keranjang. */
  asBill?: boolean
  defaultName: string
  onClose: () => void
  onConfirm: (customerName: string) => void
}) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={asBill ? 'Buka bill' : 'Simpan transaksi'}
      description={asBill ? 'Pesanan dibayar di akhir dan masih bisa ditambah. Beri nama agar mudah dicari.' : 'Masukkan nama pelanggan agar mudah dicari saat akan membayar di akhir.'}
      className="max-w-[420px]"
    >
      {open && <SaveOrderForm key={defaultName} asBill={asBill} defaultName={defaultName} onClose={onClose} onConfirm={onConfirm} />}
    </Dialog>
  )
}

function SaveOrderForm({
  asBill,
  defaultName,
  onClose,
  onConfirm,
}: {
  asBill: boolean
  defaultName: string
  onClose: () => void
  onConfirm: (customerName: string) => void
}) {
  const [name, setName] = useState(defaultName)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const id = setTimeout(() => inputRef.current?.focus(), 40)
    return () => clearTimeout(id)
  }, [])

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const clean = name.trim()
    if (!clean) {
      inputRef.current?.focus()
      return
    }
    onConfirm(clean)
    onClose()
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <TextField
        ref={inputRef}
        label="Nama pelanggan"
        placeholder="Mis. Pak Andi, Meja 4, Kak Dina"
        value={name}
        maxLength={40}
        onChange={(e) => setName(e.target.value)}
      />
      <div className="flex gap-2">
        <Button variant="secondary" size="lg" className="flex-1" onClick={onClose}>
          Batal
        </Button>
        <Button type="submit" size="lg" className="flex-[2]" disabled={!name.trim()}>
          {asBill ? 'Buka bill' : 'Simpan pesanan'}
        </Button>
      </div>
    </form>
  )
}

export function SavedOrdersDialog({
  open,
  openBillOn,
  bills,
  orders,
  settings,
  onClose,
  onOpenBill,
  onCancelBill,
  onLoad,
  onDelete,
}: {
  open: boolean
  openBillOn: boolean
  /** Bill lama tetap tampil walau open bill sudah dimatikan. */
  bills: Bill[]
  orders: SavedOrder[]
  settings: ReceiptSettings
  onClose: () => void
  onOpenBill: (bill: Bill) => void
  onCancelBill: (bill: Bill) => void
  onLoad: (order: SavedOrder) => void
  onDelete: (id: string) => void
}) {
  const taxRules = useTaxStore((s) => s.rules)
  // Ambil pesanan yang disimpan atau ditutup di perangkat lain.
  useEffect(() => {
    if (open) void useSyncStore.getState().syncNow({ pull: true })
  }, [open])
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={openBillOn || bills.length ? 'Bill dan transaksi tersimpan' : 'Transaksi tersimpan'}
      description="Pilih nama pelanggan untuk melanjutkan pesanan ke pembayaran."
      className="max-w-[500px]"
    >
      <div className="scroll-touch flex max-h-[min(58dvh,380px)] flex-col gap-2.5">
        <BillList bills={bills} settings={settings} onOpen={onOpenBill} onCancel={onCancelBill} />
        {orders.length === 0 && bills.length === 0 ? (
          <p className="m-0 py-8 text-center text-sm text-ink-muted">
            {openBillOn ? 'Belum ada bill yang terbuka. Tekan ' : 'Belum ada transaksi tersimpan. Tekan '}
            <strong>{openBillOn ? 'Buka bill' : 'Simpan'}</strong>
            {openBillOn ? ' di kanan bawah untuk membuka bill.' : ' di kanan bawah untuk menahan pesanan.'}
          </p>
        ) : (
          orders.map((o) => {
            const qty = o.lines.reduce((s, l) => s + l.qty, 0)
            const total = calculateTotalsWithTaxes(o.lines, settings.roundTo100, o.orderType, o.orderDiscount, taxRules).total
            return (
              <div
                key={o.id}
                className="flex items-center justify-between gap-3 rounded-card border border-line bg-card p-3.5 transition hover:border-brand"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="truncate text-[15px] font-extrabold text-ink">{o.customerName}</span>
                    {o.isMember && (
                      <span className="rounded-badge bg-core-soft px-1.5 py-0.5 text-[10px] font-extrabold text-core">
                        ★ MEMBER
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-ink-muted">
                    {orderTypeLabel[o.orderType]}
                    {o.table ? ` · Meja ${o.table}` : ''} · {qty} item · {clock(new Date(o.savedAt))}
                  </div>
                  <div className="text-xs font-extrabold text-brand">{formatRupiah(total)}</div>
                </div>
                <div className="flex flex-none items-center gap-1.5">
                  <Button size="sm" onClick={() => onLoad(o)}>
                    Buka
                  </Button>
                  <button
                    type="button"
                    aria-label={`Hapus transaksi ${o.customerName}`}
                    onClick={() => onDelete(o.id)}
                    className="flex size-10 cursor-pointer items-center justify-center rounded-control border border-line bg-card text-ink-muted hover:bg-danger-soft hover:text-danger"
                  >
                    <Icon name="trash" size={16} />
                  </button>
                </div>
              </div>
            )
          })
        )}
      </div>
    </Dialog>
  )
}
