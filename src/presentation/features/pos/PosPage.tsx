import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { PosHeader } from './PosHeader'
import { LineDialogs, type LineDialogTarget } from './LineDialogs'
import { DiscountDialog, type DiscountTarget } from './DiscountDialog'
import { MemberDialog } from './MemberDialog'
import { Badge, Button, Icon, Segmented } from '../../components/ui'
import { useCartStore } from '../../stores/cart-store'
import { useCashierStore } from '../../stores/cashier-store'
import { container } from '@/di/container'
import { calculateTotals, isPriceChanged, lineDiscount, lineGross, lineTotal } from '@/domain/usecases/calculate-totals'
import { priceFor, qtyOfMenuItem } from '@/domain/usecases/cart'
import { channelLabel, orderTypeLabel, type Channel, type OrderType } from '@/domain/entities/order'
import { addonsForItem } from '@/domain/entities/menu'
import { memberOnlyIds, pickableDiscounts } from '@/domain/entities/discount'
import { defaultMemberSettings, pointsFor } from '@/domain/entities/member'
import { activeChannels, defaultPaymentSettings } from '@/domain/entities/payment-settings'
import { TablePicker } from './TablePicker'
import { defaultReceiptSettings } from '@/domain/entities/receipt-settings'
import { formatRupiah } from '@/core/lib/money'
import { cn } from '@/core/lib/cn'
import { useKasirTouchMode } from '../../hooks/useKasirTouchMode'

const tints = ['bg-[#F3E7DA] text-[#7A4A1E]', 'bg-brand-soft text-brand-hover', 'bg-[#FBE9E2] text-[#9A3412]', 'bg-[#FDF3D8] text-[#7C5A06]']
const allOrderTypes = (Object.keys(orderTypeLabel) as OrderType[]).map((v) => ({ value: v, label: orderTypeLabel[v] }))

/**
 * Kasir depan: menu di kiri, pesanan di kanan. Bayar di depan saja (v1).
 * Ramah tablet: dua kolom mulai 768px (tablet portrait), tiap kolom gulir sendiri.
 */
export function PosPage() {
  useKasirTouchMode()
  const navigate = useNavigate()
  const c = container()
  const categories = useLiveQuery(() => c.catalog.categories(), []) ?? []
  const menuRaw = useLiveQuery(() => c.catalog.menuItems(), [])
  const menu = useMemo(() => menuRaw ?? [], [menuRaw])
  const settings = useLiveQuery(() => c.catalog.receiptSettings(), []) ?? defaultReceiptSettings
  const payment = useLiveQuery(() => c.catalog.paymentSettings(), []) ?? defaultPaymentSettings
  const tables = useLiveQuery(() => c.catalog.tables(), []) ?? []
  const sharedAddons = useLiveQuery(() => c.catalog.sharedAddons(), []) ?? []
  const discounts = useLiveQuery(() => c.catalog.discounts(), []) ?? []
  const members = useLiveQuery(() => c.members.list(), []) ?? []
  const memberSettings = useLiveQuery(() => c.members.settings(), []) ?? defaultMemberSettings
  const cart = useCartStore()
  // Ojol dan kanal mengikuti pengaturan Metode bayar di dashboard.
  const channels = activeChannels(payment).map((v) => ({ value: v, label: channelLabel[v] }))
  const orderTypes = allOrderTypes.filter((o) => o.value !== 'online' || channels.length > 0 || cart.orderType === 'online')
  const cashier = useCashierStore((s) => s.cashier)
  const [cat, setCat] = useState<string>('all')
  const [q, setQ] = useState('')
  const [dialog, setDialog] = useState<LineDialogTarget | null>(null)
  const [discountDialog, setDiscountDialog] = useState<DiscountTarget | null>(null)
  const [memberOpen, setMemberOpen] = useState(false)

  const visible = useMemo(
    () => menu.filter((m) => (cat === 'all' || m.categoryId === cat) && m.name.toLowerCase().includes(q.trim().toLowerCase())),
    [menu, cat, q],
  )
  const tintOf = (categoryId: string) => tints[Math.max(0, categories.findIndex((x) => x.id === categoryId)) % tints.length]
  const totals = calculateTotals(cart.lines, settings, cart.orderType, cart.orderDiscount)
  const itemsTotal = totals.subtotal + totals.discount
  const online = cart.orderType === 'online'
  const needChannel = online && !cart.channel

  return (
    <div className="flex min-h-dvh flex-col bg-page md:h-dvh">
      <PosHeader />
      <div className="flex min-h-0 flex-1 flex-col gap-4 p-4 md:flex-row md:gap-3 md:p-3 lg:gap-4 lg:p-4">
        {/* Menu */}
        <section className="flex min-h-0 min-w-0 flex-1 flex-col gap-3">
          <div className="flex flex-wrap gap-2">
            <label className="flex h-12 min-w-[180px] flex-1 items-center gap-2 rounded-control border border-line-strong bg-card px-3.5">
              <Icon name="search" className="text-ink-muted" />
              <span className="sr-only">Cari menu</span>
              <input value={q} onChange={(e) => setQ(e.target.value)} type="search" enterKeyHint="search" placeholder="Cari menu" className="h-full min-w-0 flex-1 border-0 bg-transparent text-base outline-none" />
              {q && (
                <button type="button" aria-label="Hapus pencarian" onClick={() => setQ('')} className="-mr-2 flex size-11 flex-none cursor-pointer items-center justify-center rounded-control border-0 bg-transparent text-ink-muted active:bg-sunken">
                  <Icon name="x" size={18} />
                </button>
              )}
            </label>
            <Button size="lg" variant="secondary" onClick={() => setDialog({ kind: 'custom' })}>
              <Icon name="plus" /> Item custom
            </Button>
          </div>
          <div className="scrollbar-none -mx-4 flex snap-x gap-2 overflow-x-auto overscroll-x-contain px-4 md:-mx-3 md:px-3 lg:-mx-4 lg:px-4" role="tablist" aria-label="Kategori">
            {[{ id: 'all', name: 'Semua' }, ...categories].map((k) => (
              <button
                key={k.id}
                type="button"
                role="tab"
                aria-selected={cat === k.id}
                onClick={() => setCat(k.id)}
                className={cn(
                  'h-12 flex-none cursor-pointer snap-start rounded-full border px-5 text-[15px] font-bold select-none',
                  cat === k.id ? 'border-ink bg-ink text-white' : 'border-line bg-card text-ink active:bg-sunken',
                )}
              >
                {k.name}
              </button>
            ))}
          </div>
          <div className="scroll-touch grid min-h-0 flex-1 auto-rows-min grid-cols-[repeat(auto-fill,minmax(150px,1fr))] md:grid-cols-[repeat(auto-fill,minmax(180px,1fr))] xl:grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-3 pb-2">
            {visible.map((m) => {
              const qty = qtyOfMenuItem(cart.lines, m.id)
              return (
                <button
                  key={m.id}
                  type="button"
                  disabled={!m.available}
                  onClick={() => cart.addMenuItem(m)}
                  className={cn(
                    'relative flex min-h-[132px] cursor-pointer flex-col items-start gap-2 rounded-card border bg-card p-3 text-left text-ink transition-[background-color,transform] select-none active:scale-[0.97] active:bg-sunken disabled:cursor-not-allowed disabled:active:scale-100',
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
        <aside className="flex min-h-0 flex-col rounded-card border border-line bg-card md:w-[340px] md:flex-none lg:w-[380px] xl:w-[420px]" aria-label="Pesanan">
          <div className="flex flex-col gap-3 border-b border-line-soft p-4">
            <div className="flex items-baseline justify-between">
              <h2 className="m-0 text-lg font-extrabold">Pesanan baru</h2>
              <span className="text-[13px] text-ink-muted">{cart.lines.reduce((s, l) => s + l.qty, 0)} item</span>
            </div>
            <Segmented block size="sm" label="Tipe pesanan" value={cart.orderType} options={orderTypes} onChange={(t) => cart.setOrderType(t, menu)} />
            {cart.orderType === 'dine_in' && <TablePicker tables={tables} value={cart.table} onChange={cart.setTable} />}
            {online && (
              <div className="flex flex-col gap-1.5">
                <span className="text-[13px] font-semibold text-ink-soft">Kanal ojol (input manual dari aplikasi mitra)</span>
                <Segmented block size="sm" label="Kanal ojol" value={cart.channel ?? ('' as Channel)} options={channels} onChange={cart.setChannel} />
              </div>
            )}
            {cart.member ? (
              <div className="flex items-center gap-2 rounded-control border border-brand bg-brand-soft py-1 pr-1 pl-3">
                <Icon name="star" size={18} className="flex-none text-brand" />
                <button type="button" onClick={() => setMemberOpen(true)} className="flex min-h-11 min-w-0 flex-1 cursor-pointer flex-col items-start justify-center border-0 bg-transparent p-0 text-left text-ink">
                  <span className="truncate text-[15px] font-bold">{cart.member.name}</span>
                  <span className="text-[13px] text-ink-soft">
                    {members.find((m) => m.id === cart.member!.id)?.points ?? 0} poin
                    {memberSettings.pointsOn && pointsFor(totals.subtotal, memberSettings) > 0 && ` · +${pointsFor(totals.subtotal, memberSettings)} dari pesanan ini`}
                  </span>
                </button>
                <button type="button" aria-label="Lepas member" onClick={() => cart.setMember(null, memberOnlyIds(discounts))} className="flex size-11 flex-none cursor-pointer items-center justify-center rounded-control border-0 bg-transparent text-ink-muted active:bg-sunken">
                  <Icon name="x" size={18} />
                </button>
              </div>
            ) : (
              <Button variant="secondary" size="sm" className="justify-start" onClick={() => setMemberOpen(true)}>
                <Icon name="star" size={16} /> Member <span className="font-normal text-ink-muted">(opsional)</span>
              </Button>
            )}
          </div>
          <div className="scroll-touch flex min-h-[160px] flex-1 flex-col">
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
                    {l.discount && lineDiscount(l) > 0 && (
                      <div className="flex items-center justify-between gap-2 pl-2 text-[13px] font-semibold text-success">
                        <span>Diskon {l.discount.name}</span>
                        <span className="flex items-center gap-1">
                          −{formatRupiah(lineDiscount(l))}
                          <button type="button" aria-label={`Hapus diskon ${l.name}`} onClick={() => cart.setLineDiscount(l.id, null)} className="-my-2 -mr-2 flex size-11 cursor-pointer items-center justify-center rounded-control border-0 bg-transparent text-ink-muted hover:bg-sunken active:bg-sunken">
                            <Icon name="x" size={16} />
                          </button>
                        </span>
                      </div>
                    )}
                    {l.addons.map((a, i) => (
                      <div key={i} className="flex items-center justify-between gap-2 pl-2 text-[13px] text-ink-soft">
                        <span className="flex items-center gap-1.5">
                          + {a.name} {a.isCustom && <Badge tone="brand">CUSTOM</Badge>}
                        </span>
                        <span className="flex items-center gap-1">
                          {formatRupiah(a.price)}
                          <button type="button" aria-label={`Hapus ${a.name}`} onClick={() => cart.removeAddon(l.id, i)} className="-my-2 -mr-2 flex size-11 cursor-pointer items-center justify-center rounded-control border-0 bg-transparent text-ink-muted hover:bg-sunken active:bg-sunken">
                            <Icon name="x" size={16} />
                          </button>
                        </span>
                      </div>
                    ))}
                    {/* Tombol aksi satu baris; di kolom sempit tombol jumlah turun ke baris berikutnya. */}
                    <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                      <div className="-ml-2 flex">
                        <Button variant="ghost" size="sm" className="px-2 whitespace-nowrap" onClick={() => setDialog({ kind: 'addon', lineId: l.id, lineName: l.name, menuAddons: addonsForItem(menuItem, sharedAddons) })}>
                          + Add-on
                        </Button>
                        <Button variant="ghost" size="sm" className="gap-1.5 px-2 whitespace-nowrap" aria-label={`Ubah harga ${l.name}`} onClick={() => setDialog({ kind: 'price', lineId: l.id, lineName: l.name, current: l.unitPrice, menuPrice: l.menuPrice })}>
                          <Icon name="edit" size={16} /> Harga
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="gap-1.5 px-2 whitespace-nowrap"
                          aria-label={`Diskon ${l.name}`}
                          onClick={() => setDiscountDialog({ kind: 'line', lineId: l.id, lineName: l.name, base: lineGross(l), current: l.discount ?? null })}
                        >
                          <Icon name="tag" size={16} /> Diskon
                        </Button>
                      </div>
                      <div className="ml-auto flex flex-none items-center gap-0.5">
                        <QtyButton label={`Kurangi ${l.name}`} icon="minus" onClick={() => cart.changeQty(l.id, -1)} />
                        <span className="w-8 text-center text-lg font-extrabold" aria-live="polite">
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
            <Row label="Subtotal" value={formatRupiah(itemsTotal)} />
            {cart.orderDiscount && totals.discount > 0 ? (
              <div className="-my-2 flex items-center justify-between font-semibold text-success">
                <button
                  type="button"
                  onClick={() => setDiscountDialog({ kind: 'order', base: itemsTotal, current: cart.orderDiscount })}
                  className="flex min-h-11 cursor-pointer items-center gap-1.5 border-0 bg-transparent p-0 text-left font-semibold text-success"
                >
                  <Icon name="tag" size={16} /> Diskon {cart.orderDiscount.name}
                </button>
                <span className="flex items-center gap-1">
                  −{formatRupiah(totals.discount)}
                  <button type="button" aria-label="Hapus diskon pesanan" onClick={() => cart.setOrderDiscount(null)} className="-mr-2 flex size-11 cursor-pointer items-center justify-center rounded-control border-0 bg-transparent text-ink-muted hover:bg-sunken active:bg-sunken">
                    <Icon name="x" size={16} />
                  </button>
                </span>
              </div>
            ) : (
              <button
                type="button"
                disabled={!cart.lines.length}
                onClick={() => setDiscountDialog({ kind: 'order', base: itemsTotal, current: null })}
                className="-my-1.5 flex min-h-11 cursor-pointer items-center gap-1.5 self-start border-0 bg-transparent p-0 text-sm font-bold text-brand disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Icon name="tag" size={16} /> Diskon pesanan
              </button>
            )}
            {settings.serviceOn && !online && <Row label={`Service charge ${settings.servicePct}%`} value={formatRupiah(totals.serviceCharge)} />}
            {settings.taxOn && !settings.priceIncludesTax && <Row label={`${settings.taxType} ${settings.taxPct}%`} value={formatRupiah(totals.tax)} />}
            {totals.rounding !== 0 && <Row label="Pembulatan" value={formatRupiah(totals.rounding)} />}
            <div className="flex items-baseline justify-between pt-1">
              <span className="text-base font-bold">Total</span>
              <span className="text-[26px] font-extrabold tracking-tight">{formatRupiah(totals.total)}</span>
            </div>
            <div className="flex gap-2 pt-2">
              <ClearButton disabled={!cart.lines.length} onConfirm={cart.clear} />
              <Button size="xl" className="flex-1" disabled={!cart.lines.length || needChannel} onClick={() => navigate('/kasir/bayar')}>
                {needChannel ? 'Pilih kanal ojol' : `Bayar ${formatRupiah(totals.total)}`}
              </Button>
            </div>
          </div>
        </aside>
      </div>

      <DiscountDialog
        target={discountDialog}
        presets={pickableDiscounts(discounts, discountDialog?.kind === 'order' ? 'order' : 'item', !!cart.member)}
        cashierName={cashier?.name ?? 'kasir'}
        onClose={() => setDiscountDialog(null)}
        onApply={(target, d) => (target.kind === 'order' ? cart.setOrderDiscount(d) : cart.setLineDiscount(target.lineId, d))}
      />
      <MemberDialog open={memberOpen} members={members} current={cart.member} onClose={() => setMemberOpen(false)} onPick={(m) => cart.setMember(m, memberOnlyIds(discounts))} />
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
    <button type="button" aria-label={label} onClick={onClick} className="flex size-12 cursor-pointer items-center justify-center rounded-control border border-line-strong bg-card text-ink transition-transform select-none hover:bg-sunken active:scale-95 active:bg-sunken">
      <Icon name={icon} />
    </button>
  )
}

/** Kosongkan pesanan butuh dua ketukan, agar sentuhan tak sengaja tidak menghapus pesanan. */
function ClearButton({ disabled, onConfirm }: { disabled: boolean; onConfirm: () => void }) {
  const [armed, setArmed] = useState(false)
  useEffect(() => {
    if (!armed) return
    const t = setTimeout(() => setArmed(false), 3000)
    return () => clearTimeout(t)
  }, [armed])
  return (
    <Button
      variant={armed ? 'danger' : 'secondary'}
      size="xl"
      className={cn('px-4 text-[15px] font-bold', armed && 'border border-danger')}
      disabled={disabled}
      onClick={() => {
        if (armed) {
          setArmed(false)
          onConfirm()
        } else setArmed(true)
      }}
    >
      {armed ? 'Yakin hapus?' : 'Kosongkan'}
    </Button>
  )
}
