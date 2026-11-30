import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { PosHeader } from './PosHeader'
import { LineDialogs, type LineDialogTarget } from './LineDialogs'
import { Badge, Button, Icon, Segmented } from '../../components/ui'
import { useCartStore } from '../../stores/cart-store'
import { useCashierStore } from '../../stores/cashier-store'
import { container } from '@/di/container'
import { calculateTotals, isPriceChanged, lineTotal } from '@/domain/usecases/calculate-totals'
import { priceFor, qtyOfMenuItem } from '@/domain/usecases/cart'
import { channelLabel, orderTypeLabel, type Channel, type OrderType } from '@/domain/entities/order'
import { defaultReceiptSettings } from '@/domain/entities/receipt-settings'
import { formatRupiah } from '@/core/lib/money'
import { cn } from '@/core/lib/cn'

const tints = ['bg-[#F3E7DA] text-[#7A4A1E]', 'bg-brand-soft text-brand-hover', 'bg-[#FBE9E2] text-[#9A3412]', 'bg-[#FDF3D8] text-[#7C5A06]']
const orderTypes = (Object.keys(orderTypeLabel) as OrderType[]).map((v) => ({ value: v, label: orderTypeLabel[v] }))
const channels = (Object.keys(channelLabel) as Channel[]).map((v) => ({ value: v, label: channelLabel[v] }))

/** Kasir depan: menu di kiri, pesanan di kanan. Bayar di depan saja (v1). */
export function PosPage() {
  const navigate = useNavigate()
  const c = container()
  const categories = useLiveQuery(() => c.catalog.categories(), []) ?? []
  const menuRaw = useLiveQuery(() => c.catalog.menuItems(), [])
  const menu = useMemo(() => menuRaw ?? [], [menuRaw])
  const settings = useLiveQuery(() => c.catalog.receiptSettings(), []) ?? defaultReceiptSettings
  const cart = useCartStore()
  const cashier = useCashierStore((s) => s.cashier)
  const [cat, setCat] = useState<string>('all')
  const [q, setQ] = useState('')
  const [dialog, setDialog] = useState<LineDialogTarget | null>(null)

  const visible = useMemo(
    () => menu.filter((m) => (cat === 'all' || m.categoryId === cat) && m.name.toLowerCase().includes(q.trim().toLowerCase())),
    [menu, cat, q],
  )
  const tintOf = (categoryId: string) => tints[Math.max(0, categories.findIndex((x) => x.id === categoryId)) % tints.length]
  const totals = calculateTotals(cart.lines, settings, cart.orderType)
  const online = cart.orderType === 'online'
  const needChannel = online && !cart.channel

  return (
    <div className="flex min-h-dvh flex-col bg-page lg:h-dvh">
      <PosHeader />
      <div className="flex min-h-0 flex-1 flex-col gap-4 p-4 lg:flex-row">
        {/* Menu */}
        <section className="flex min-h-0 min-w-0 flex-1 flex-col gap-3">
          <div className="flex flex-wrap gap-2">
            <label className="flex h-12 min-w-[200px] flex-1 items-center gap-2 rounded-control border border-line-strong bg-card px-3.5">
              <Icon name="search" className="text-ink-muted" />
              <span className="sr-only">Cari menu</span>
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari menu" className="min-w-0 flex-1 border-0 bg-transparent text-[15px] outline-none" />
            </label>
            <Button size="lg" variant="secondary" onClick={() => setDialog({ kind: 'custom' })}>
              <Icon name="plus" /> Item custom
            </Button>
          </div>
          <div className="flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Kategori">
            {[{ id: 'all', name: 'Semua' }, ...categories].map((k) => (
              <button
                key={k.id}
                type="button"
                role="tab"
                aria-selected={cat === k.id}
                onClick={() => setCat(k.id)}
                className={cn(
                  'h-11 flex-none cursor-pointer rounded-full border px-[18px] text-sm font-bold',
                  cat === k.id ? 'border-ink bg-ink text-white' : 'border-line bg-card text-ink',
                )}
              >
                {k.name}
              </button>
            ))}
          </div>
          <div className="grid min-h-0 flex-1 auto-rows-min grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-3 overflow-y-auto">
            {visible.map((m) => {
              const qty = qtyOfMenuItem(cart.lines, m.id)
              return (
                <button
                  key={m.id}
                  type="button"
                  disabled={!m.available}
                  onClick={() => cart.addMenuItem(m)}
                  className={cn(
                    'relative flex min-h-[132px] cursor-pointer flex-col items-start gap-2 rounded-card border bg-card p-3 text-left text-ink disabled:cursor-not-allowed',
                    qty ? 'border-2 border-brand' : 'border-line',
                    !m.available && 'opacity-55',
                  )}
                >
                  <span className={cn('flex size-11 items-center justify-center rounded-control text-lg font-extrabold', tintOf(m.categoryId))} aria-hidden="true">
                    {m.name[0]}
                  </span>
                  <span className="text-[15px] leading-tight font-bold">{m.name}</span>
                  <span className="mt-auto text-sm font-semibold text-ink-soft">{m.available ? formatRupiah(priceFor(m, cart.orderType)) : 'Habis'}</span>
                  {qty > 0 && (
                    <span className="absolute top-2.5 right-2.5 flex size-7 items-center justify-center rounded-full bg-brand text-[13px] font-extrabold text-white" aria-label={`${qty} di pesanan`}>
                      {qty}
                    </span>
                  )}
                </button>
              )
            })}
            {visible.length === 0 && <p className="col-span-full m-0 p-6 text-center text-sm text-ink-muted">Menu tidak ditemukan. Pakai Item custom untuk pesanan di luar menu.</p>}
          </div>
        </section>

        {/* Pesanan */}
        <aside className="flex min-h-0 flex-col rounded-card border border-line bg-card lg:w-[400px] lg:flex-none" aria-label="Pesanan">
          <div className="flex flex-col gap-3 border-b border-line-soft p-4">
            <div className="flex items-baseline justify-between">
              <h2 className="m-0 text-lg font-extrabold">Pesanan baru</h2>
              <span className="text-[13px] text-ink-muted">{cart.lines.reduce((s, l) => s + l.qty, 0)} item</span>
            </div>
            <Segmented size="sm" label="Tipe pesanan" value={cart.orderType} options={orderTypes} onChange={(t) => cart.setOrderType(t, menu)} />
            {online && (
              <div className="flex flex-col gap-1.5">
                <span className="text-[13px] font-semibold text-ink-soft">Kanal ojol (input manual dari aplikasi mitra)</span>
                <Segmented size="sm" label="Kanal ojol" value={cart.channel ?? ('' as Channel)} options={channels} onChange={cart.setChannel} />
              </div>
            )}
          </div>
          <div className="flex min-h-[160px] flex-1 flex-col overflow-y-auto">
            {cart.lines.length === 0 ? (
              <p className="m-auto p-6 text-center text-sm text-ink-muted">Ketuk menu untuk menambah pesanan.</p>
            ) : (
              cart.lines.map((l) => {
                const menuItem = l.menuItemId ? menu.find((m) => m.id === l.menuItemId) : undefined
                return (
                  <div key={l.id} className="flex flex-col gap-2 border-b border-line-soft px-4 py-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 flex-col gap-0.5">
                        <span className="flex flex-wrap items-center gap-1.5 text-[15px] font-bold">
                          {l.name}
                          {l.isCustom && <Badge tone="brand">CUSTOM</Badge>}
                        </span>
                        <span className="text-[13px] text-ink-muted">
                          {formatRupiah(l.unitPrice)}
                          {isPriceChanged(l) && (
                            <>
                              {' '}
                              <s>{formatRupiah(l.menuPrice ?? 0)}</s> <span className="font-semibold text-warning">harga diubah</span>
                            </>
                          )}
                        </span>
                      </div>
                      <span className="text-[15px] font-bold whitespace-nowrap">{formatRupiah(lineTotal(l))}</span>
                    </div>
                    {l.addons.map((a, i) => (
                      <div key={i} className="flex items-center justify-between gap-2 pl-2 text-[13px] text-ink-soft">
                        <span className="flex items-center gap-1.5">
                          + {a.name} {a.isCustom && <Badge tone="brand">CUSTOM</Badge>}
                        </span>
                        <span className="flex items-center gap-1">
                          {formatRupiah(a.price)}
                          <button type="button" aria-label={`Hapus ${a.name}`} onClick={() => cart.removeAddon(l.id, i)} className="flex size-7 cursor-pointer items-center justify-center rounded-control border-0 bg-transparent text-ink-muted hover:bg-sunken">
                            <Icon name="x" size={14} />
                          </button>
                        </span>
                      </div>
                    ))}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex gap-1">
                        <Button variant="ghost" size="sm" onClick={() => setDialog({ kind: 'addon', lineId: l.id, lineName: l.name, menuAddons: menuItem?.addons ?? [] })}>
                          + Add-on
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => setDialog({ kind: 'price', lineId: l.id, lineName: l.name, current: l.unitPrice, menuPrice: l.menuPrice })}>
                          Ubah harga
                        </Button>
                      </div>
                      <div className="flex items-center gap-1">
                        <QtyButton label={`Kurangi ${l.name}`} icon="minus" onClick={() => cart.changeQty(l.id, -1)} />
                        <span className="w-8 text-center text-base font-extrabold" aria-live="polite">
                          {l.qty}
                        </span>
                        <QtyButton label={`Tambah ${l.name}`} icon="plus" onClick={() => cart.changeQty(l.id, 1)} />
                      </div>
                    </div>
                  </div>
                )
              })
            )}
          </div>
          <div className="flex flex-col gap-1.5 border-t border-line p-4 text-sm">
            <Row label="Subtotal" value={formatRupiah(totals.subtotal)} />
            {settings.serviceOn && !online && <Row label={`Service charge ${settings.servicePct}%`} value={formatRupiah(totals.serviceCharge)} />}
            {settings.taxOn && !settings.priceIncludesTax && <Row label={`${settings.taxType} ${settings.taxPct}%`} value={formatRupiah(totals.tax)} />}
            {totals.rounding !== 0 && <Row label="Pembulatan" value={formatRupiah(totals.rounding)} />}
            <div className="flex items-baseline justify-between pt-1">
              <span className="text-base font-bold">Total</span>
              <span className="text-[26px] font-extrabold tracking-tight">{formatRupiah(totals.total)}</span>
            </div>
            <div className="flex gap-2 pt-2">
              <Button variant="secondary" size="lg" disabled={!cart.lines.length} onClick={cart.clear}>
                Kosongkan
              </Button>
              <Button size="lg" className="flex-1" disabled={!cart.lines.length || needChannel} onClick={() => navigate('/kasir/bayar')}>
                {needChannel ? 'Pilih kanal ojol' : `Bayar ${formatRupiah(totals.total)}`}
              </Button>
            </div>
          </div>
        </aside>
      </div>

      <LineDialogs
        target={dialog}
        cashierName={cashier?.name ?? 'kasir'}
        onClose={() => setDialog(null)}
        onCustom={cart.addCustomItem}
        onAddon={cart.addAddon}
        onPrice={cart.setUnitPrice}
      />
    </div>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between">
      <span className="text-ink-soft">{label}</span>
      <span>{value}</span>
    </div>
  )
}

function QtyButton({ label, icon, onClick }: { label: string; icon: 'plus' | 'minus'; onClick: () => void }) {
  return (
    <button type="button" aria-label={label} onClick={onClick} className="flex size-11 cursor-pointer items-center justify-center rounded-control border border-line-strong bg-card text-ink hover:bg-sunken">
      <Icon name={icon} />
    </button>
  )
}
