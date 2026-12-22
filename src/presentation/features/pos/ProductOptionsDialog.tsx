import { useRef, useState } from 'react'
import { Button, Dialog, Icon } from '../../components/ui'
import type { Addon, AddonGroup, MenuItem } from '@/domain/entities/menu'
import type { LineAddon, OrderLine } from '@/domain/entities/order'
import { isGroupFull, missingGroups, selectedCount, toggleGroupOption } from '@/domain/usecases/addon-groups'
import { discountAmount, fromMaster, type AppliedDiscount, type Discount } from '@/domain/entities/discount'
import { formatRupiah } from '@/core/lib/money'
import { cn } from '@/core/lib/cn'

export type ProductOptionsTarget =
  | { mode: 'add'; item: MenuItem; basePrice: number; availableAddons: Addon[]; groups: AddonGroup[] }
  | { mode: 'edit'; line: OrderLine; basePrice: number; availableAddons: Addon[]; groups: AddonGroup[] }

interface Props {
  target: ProductOptionsTarget | null
  itemDiscounts: Discount[]
  onClose: () => void
  onAdd: (payload: {
    item: MenuItem
    qty: number
    unitPrice: number
    addons: LineAddon[]
    discount: AppliedDiscount | null
    note: string | null
  }) => void
  onUpdate: (
    lineId: string,
    payload: {
      qty: number
      unitPrice: number
      addons: LineAddon[]
      discount: AppliedDiscount | null
      note: string | null
    },
  ) => void
  onDelete: (lineId: string) => void
}

/**
 * Pop-up Opsi Produk (saat memilih menu di grid ATAU saat mengetuk item di keranjang untuk ubah ulang):
 * - Kategori add-on (wajib/opsional, pilih satu/lebih); yang wajib harus dipilih sebelum masuk keranjang
 * - Add-on (multi-pilih dari pengaturan Add-on)
 * - Diskon produk (terpisah dari diskon pesanan, dari pengaturan Diskon cakupan item)
 * - Harga nego (ubah harga satuan langsung + reset harga normal)
 * - Catatan / deskripsi manual
 * - Jumlah (qty stepper) & tombol hapus (khusus mode edit)
 */
export function ProductOptionsDialog({ target, itemDiscounts, onClose, onAdd, onUpdate, onDelete }: Props) {
  const name = target ? (target.mode === 'add' ? target.item.name : target.line.name) : ''
  const basePrice = target?.basePrice ?? 0

  return (
    <Dialog
      open={!!target}
      onClose={onClose}
      title={name}
      description={target ? `Harga normal ${formatRupiah(basePrice)}` : undefined}
      className="max-w-[500px]"
    >
      {target && (
        <Body
          key={target.mode === 'add' ? `add-${target.item.id}` : `edit-${target.line.id}`}
          target={target}
          itemDiscounts={itemDiscounts}
          onClose={onClose}
          onAdd={onAdd}
          onUpdate={onUpdate}
          onDelete={onDelete}
        />
      )}
    </Dialog>
  )
}

function Body({
  target,
  itemDiscounts,
  onClose,
  onAdd,
  onUpdate,
  onDelete,
}: Omit<Props, 'target'> & { target: ProductOptionsTarget }) {
  const isEdit = target.mode === 'edit'
  const initLine = isEdit ? target.line : null

  const [qty, setQty] = useState(initLine?.qty ?? 1)
  const [unitPrice, setUnitPrice] = useState(initLine?.unitPrice ?? target.basePrice)
  const [selectedAddons, setSelectedAddons] = useState<LineAddon[]>(initLine?.addons ?? [])
  const [selectedDiscount, setSelectedDiscount] = useState<AppliedDiscount | null>(initLine?.discount ?? null)
  const [note, setNote] = useState(initLine?.note ?? '')

  /** Kategori wajib yang ditandai karena kasir menekan Tambah sebelum memilih. */
  const [showMissing, setShowMissing] = useState(false)
  const groupRefs = useRef<Record<string, HTMLElement | null>>({})

  // Cocokkan lewat id: dua kategori boleh punya pilihan bernama sama. Nama+harga hanya untuk add-on ketikan kasir.
  const sameAddon = (x: LineAddon, a: Addon) => (x.addonId ? x.addonId === a.id : x.name === a.name && x.price === a.price)
  const hasAddon = (a: Addon) => selectedAddons.some((x) => sameAddon(x, a))
  const missing = missingGroups(target.groups, selectedAddons)
  /** Terpilih di baris ini tetapi tidak lagi ditawarkan (dihapus/dilepas pemilik, atau add-on custom). */
  const others = selectedAddons.filter(
    (x) => !target.availableAddons.some((a) => sameAddon(x, a)) && !target.groups.some((g) => g.options.some((o) => o.id === x.addonId)),
  )

  const toggleAddon = (a: Addon) => {
    if (hasAddon(a)) {
      setSelectedAddons((prev) => prev.filter((x) => !sameAddon(x, a)))
    } else {
      setSelectedAddons((prev) => [...prev, { addonId: a.id, name: a.name, price: a.price, isCustom: false }])
    }
  }

  const addonSum = selectedAddons.reduce((s, a) => s + a.price, 0)
  const gross = (unitPrice + addonSum) * qty
  const discCut = selectedDiscount ? discountAmount(selectedDiscount, gross) : 0
  const net = Math.max(0, gross - discCut)
  const isNego = unitPrice !== target.basePrice

  const submit = () => {
    if (missing.length > 0) {
      setShowMissing(true)
      groupRefs.current[missing[0].id]?.scrollIntoView({ block: 'start', behavior: 'smooth' })
      return
    }
    const cleanNote = note.trim() || null
    if (target.mode === 'add') {
      onAdd({
        item: target.item,
        qty,
        unitPrice,
        addons: selectedAddons,
        discount: selectedDiscount,
        note: cleanNote,
      })
    } else {
      onUpdate(target.line.id, {
        qty,
        unitPrice,
        addons: selectedAddons,
        discount: selectedDiscount,
        note: cleanNote,
      })
    }
    onClose()
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="scroll-touch flex max-h-[min(56dvh,370px)] flex-col gap-4 pr-0.5">
        {/* Kategori add-on */}
        {target.groups.map((g) => {
          const full = isGroupFull(g, selectedAddons)
          const count = selectedCount(g, selectedAddons)
          const isMissing = showMissing && g.required && count === 0
          return (
            <section
              key={g.id}
              ref={(el) => {
                groupRefs.current[g.id] = el
              }}
              role={g.multiple ? 'group' : 'radiogroup'}
              aria-label={g.name}
              className="flex flex-col gap-2 border-b border-line-soft pb-3 last:border-b-0"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                <span className="text-sm font-extrabold text-ink">{g.name}</span>
                <span className="text-[11px] text-ink-muted">
                  <span className={cn('font-bold', isMissing ? 'text-danger' : g.required ? 'text-brand' : 'text-ink-muted')}>
                    {g.required ? 'Harus dipilih' : 'Opsional'}
                  </span>
                  {' · '}
                  {!g.multiple ? 'Pilih 1' : g.maxSelect ? `Maks. ${g.maxSelect} (${count} dipilih)` : 'Bisa lebih dari satu'}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {g.options.map((o) => {
                  const on = selectedAddons.some((x) => x.addonId === o.id)
                  return (
                    <OptionButton
                      key={o.id}
                      name={o.name}
                      price={o.price}
                      on={on}
                      radio={!g.multiple}
                      disabled={full && !on}
                      onClick={() => setSelectedAddons((prev) => toggleGroupOption(g, o, prev))}
                    />
                  )
                })}
              </div>
              {isMissing && (
                <span role="alert" className="text-xs font-bold text-danger">
                  Pilih {g.name} dulu
                </span>
              )}
            </section>
          )
        })}

        {others.length > 0 && (
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-ink">Tambahan lain</span>
              <span className="text-[11px] text-ink-muted">Ketuk untuk melepas</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {others.map((x, i) => (
                <OptionButton
                  key={`${x.addonId ?? x.name}-${i}`}
                  name={x.name}
                  price={x.price}
                  on
                  onClick={() => setSelectedAddons((prev) => prev.filter((y) => y !== x))}
                />
              ))}
            </div>
          </div>
        )}

        {/* Add-on */}
        {target.availableAddons.length > 0 && (
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-ink">Add-on</span>
              <span className="text-[11px] text-ink-muted">Opsional · bisa pilih lebih dari satu</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {target.availableAddons.map((a) => {
                const on = hasAddon(a)
                return (
                  <OptionButton key={a.id} name={a.name} price={a.price} on={on} onClick={() => toggleAddon(a)} />
                )
              })}
            </div>
          </div>
        )}

        {/* Diskon produk (terpisah dari diskon pesanan) */}
        {itemDiscounts.length > 0 && (
          <div className="flex flex-col gap-2 border-t border-line-soft pt-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-ink">Diskon produk</span>
              <span className="text-[11px] text-ink-muted">Khusus item ini</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {itemDiscounts.map((d) => {
                const on = selectedDiscount?.discountId === d.id
                const subTxt =
                  d.kind === 'percent'
                    ? `Potong ${d.value}%${d.maxAmount ? ` maks ${formatRupiah(d.maxAmount)}` : ''}`
                    : `Potong ${formatRupiah(d.value)}`
                return (
                  <button
                    key={d.id}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setSelectedDiscount(on ? null : fromMaster(d))}
                    className={cn(
                      'flex cursor-pointer flex-col justify-center rounded-control border-2 px-3 py-2 text-left transition select-none active:scale-[0.98]',
                      on ? 'border-success bg-success-soft' : 'border-line bg-card hover:bg-page',
                    )}
                  >
                    <span className={cn('text-xs font-extrabold', on ? 'text-success' : 'text-ink')}>{d.name}</span>
                    <span className="text-[11px] text-ink-muted">{subTxt}</span>
                  </button>
                )
              })}
            </div>
          </div>
        )}

        {/* Harga Nego */}
        <div className="flex flex-col gap-1.5 border-t border-line-soft pt-3">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="pos-nego-price" className="text-xs font-extrabold text-ink">
              Harga nego (opsional)
            </label>
            {isNego && (
              <button
                type="button"
                onClick={() => setUnitPrice(target.basePrice)}
                className="cursor-pointer border-0 bg-transparent p-0 text-[11px] font-bold text-brand hover:underline"
              >
                Kembalikan harga normal
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <div className="flex h-11 flex-1 items-center gap-1.5 rounded-control border border-line-strong bg-card px-3 focus-within:border-brand">
              <span className="text-xs font-bold text-ink-muted">Rp</span>
              <input
                id="pos-nego-price"
                type="number"
                inputMode="numeric"
                min={0}
                step={500}
                value={unitPrice}
                onChange={(e) => {
                  const v = parseInt(e.target.value, 10)
                  setUnitPrice(Number.isNaN(v) || v < 0 ? 0 : v)
                }}
                className="h-full w-full border-0 bg-transparent text-sm font-extrabold text-ink outline-none"
              />
            </div>
            {isNego && (
              <span className="flex-none rounded-badge bg-warning-soft px-2.5 py-1.5 text-[11px] font-bold text-warning">
                Harga nego
              </span>
            )}
          </div>
          <span className="text-[11px] text-ink-muted">
            Ubah harga satuan langsung jika melayani saudara/teman. Biarkan sama untuk harga normal.
          </span>
        </div>

        {/* Catatan / Deskripsi Manual */}
        <div className="flex flex-col gap-1.5 border-t border-line-soft pt-3">
          <label htmlFor="pos-item-note" className="text-xs font-extrabold text-ink">
            Catatan / deskripsi (opsional)
          </label>
          <textarea
            id="pos-item-note"
            rows={2}
            maxLength={80}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Mis. Es dipisah, tanpa sedotan, tidak terlalu manis..."
            className="w-full resize-none rounded-control border border-line-strong bg-card px-3 py-2 text-sm text-ink outline-none focus:border-brand"
          />
        </div>
      </div>

      {/* Footer sticky */}
      <div className="flex items-center gap-2 border-t border-line pt-3">
        {isEdit && (
          <button
            type="button"
            aria-label="Hapus dari keranjang"
            title="Hapus dari keranjang"
            onClick={() => {
              onDelete(target.line.id)
              onClose()
            }}
            className="flex size-12 flex-none cursor-pointer items-center justify-center rounded-control border border-danger/30 bg-danger-soft text-danger active:scale-95"
          >
            <Icon name="trash" size={18} />
          </button>
        )}
        <div className="flex flex-none items-center gap-1 rounded-control border border-line bg-page p-1">
          <button
            type="button"
            aria-label="Kurangi jumlah"
            onClick={() => setQty((q) => Math.max(1, q - 1))}
            className="flex size-10 cursor-pointer items-center justify-center rounded-[8px] border-0 bg-sunken text-ink active:scale-95"
          >
            <Icon name="minus" size={16} />
          </button>
          <span className="w-8 text-center text-base font-extrabold text-ink">{qty}</span>
          <button
            type="button"
            aria-label="Tambah jumlah"
            onClick={() => setQty((q) => Math.min(99, q + 1))}
            className="flex size-10 cursor-pointer items-center justify-center rounded-[8px] border-0 bg-brand-soft text-brand active:scale-95"
          >
            <Icon name="plus" size={16} />
          </button>
        </div>
        <Button size="lg" className="flex-1" onClick={submit}>
          {isEdit ? `Simpan · ${formatRupiah(net)}` : `+ Tambah · ${formatRupiah(net)}`}
        </Button>
      </div>
    </div>
  )
}

function OptionButton({
  name,
  price,
  on,
  radio,
  disabled,
  onClick,
}: {
  name: string
  price: number
  on: boolean
  /** Pilih satu: tampil sebagai radio (bulat). */
  radio?: boolean
  disabled?: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      {...(radio ? { role: 'radio', 'aria-checked': on } : { 'aria-pressed': on })}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'flex min-h-11 cursor-pointer items-center justify-between gap-2 rounded-control border-2 px-3 py-2 text-left transition select-none active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45',
        on ? 'border-brand bg-brand-soft' : 'border-line bg-card hover:bg-page',
      )}
    >
      <span className="min-w-0">
        <span className="block truncate text-xs font-bold text-ink">{name}</span>
        <span className="block text-[11px] text-ink-muted">{price > 0 ? `+${formatRupiah(price)}` : 'Gratis'}</span>
      </span>
      <span
        className={cn(
          'flex size-5 flex-none items-center justify-center',
          radio ? 'rounded-full' : 'rounded-badge',
          on ? 'bg-brand text-white' : 'border border-line bg-card',
        )}
      >
        {on && <Icon name="check" size={12} />}
      </span>
    </button>
  )
}
