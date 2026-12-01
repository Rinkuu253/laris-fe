import { useState } from 'react'
import { Button, Dialog, Icon, MoneyField, TextField } from '../../components/ui'
import { customItemInputSchema, type LineAddon } from '@/domain/entities/order'
import type { Addon } from '@/domain/entities/menu'
import { formatRupiah } from '@/core/lib/money'

type Target = { kind: 'custom' } | { kind: 'addon'; lineId: string; lineName: string; menuAddons: Addon[] } | { kind: 'price'; lineId: string; lineName: string; current: number; menuPrice: number | null }

interface Props {
  target: Target | null
  cashierName: string
  onClose: () => void
  onCustom: (v: { name: string; price: number; qty: number }) => void
  onAddon: (lineId: string, a: LineAddon) => void
  onPrice: (lineId: string, price: number) => void
}

export type LineDialogTarget = Target

/**
 * Item custom, add-on custom, dan ubah harga. Semua kasir boleh tanpa PIN,
 * tetapi setiap perubahan tercatat atas nama kasir.
 */
export function LineDialogs({ target, cashierName, onClose, onCustom, onAddon, onPrice }: Props) {
  return (
    <Dialog
      open={!!target}
      onClose={onClose}
      title={target?.kind === 'custom' ? 'Item custom' : target?.kind === 'addon' ? 'Tambah add-on' : 'Ubah harga'}
      description={
        target?.kind === 'custom'
          ? 'Untuk pesanan yang belum ada di menu.'
          : target?.kind === 'addon'
            ? `Untuk ${target.lineName}.`
            : target?.kind === 'price'
              ? `Harga satuan ${target.lineName}.`
              : undefined
      }
    >
      {target && <Body key={JSON.stringify(target)} target={target} cashierName={cashierName} onClose={onClose} onCustom={onCustom} onAddon={onAddon} onPrice={onPrice} />}
    </Dialog>
  )
}

function Body({ target, cashierName, onClose, onCustom, onAddon, onPrice }: Props & { target: Target }) {
  const [name, setName] = useState('')
  const [price, setPrice] = useState(target.kind === 'price' ? target.current : 0)
  const [qty, setQty] = useState(1)
  const [errors, setErrors] = useState<Record<string, string>>({})

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const r = customItemInputSchema.safeParse({ name: target.kind === 'price' ? 'x' : name, price, qty })
    if (!r.success) {
      setErrors(Object.fromEntries(r.error.issues.map((i) => [String(i.path[0]), i.message])))
      return
    }
    if (target.kind === 'custom') onCustom(r.data)
    if (target.kind === 'addon') onAddon(target.lineId, { addonId: null, name: r.data.name, price: r.data.price, isCustom: true })
    if (target.kind === 'price') onPrice(target.lineId, r.data.price)
    onClose()
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
      {target.kind === 'addon' && target.menuAddons.length > 0 && (
        <div className="flex flex-col gap-2">
          <span className="text-sm font-semibold">Add-on menu</span>
          <div className="flex flex-wrap gap-2">
            {target.menuAddons.map((a) => (
              <Button
                key={a.id}
                variant="soft"
                size="sm"
                onClick={() => {
                  onAddon(target.lineId, { addonId: a.id, name: a.name, price: a.price, isCustom: false })
                  onClose()
                }}
              >
                {a.name} · {formatRupiah(a.price)}
              </Button>
            ))}
          </div>
          <span className="pt-2 text-sm font-semibold">Atau add-on custom</span>
        </div>
      )}
      {target.kind !== 'price' && (
        <TextField
          label="Deskripsi (tercetak di struk)"
          placeholder={target.kind === 'custom' ? 'Mis. Teh tarik less sugar' : 'Mis. Extra keju'}
          value={name}
          maxLength={40}
          onChange={(e) => setName(e.target.value)}
          error={errors.name}
          autoFocus
        />
      )}
      <div className="flex flex-wrap gap-3">
        <div className="flex-[2_1_180px]">
          <MoneyField label="Harga satuan" value={price} onValueChange={setPrice} error={errors.price} autoFocus={target.kind === 'price'} />
        </div>
        {target.kind === 'custom' && (
          <div className="flex flex-[1_1_150px] flex-col gap-1.5">
            <span className="text-sm font-semibold text-ink" id="qty-label">
              Jumlah
            </span>
            <div className="flex items-center gap-1" role="group" aria-labelledby="qty-label">
              <StepButton label="Kurangi jumlah" icon="minus" disabled={qty <= 1} onClick={() => setQty((v) => Math.max(1, v - 1))} />
              <span className="flex-1 text-center text-xl font-extrabold" aria-live="polite">
                {qty}
              </span>
              <StepButton label="Tambah jumlah" icon="plus" onClick={() => setQty((v) => Math.min(999, v + 1))} />
            </div>
            {errors.qty ? <span className="text-[13px] font-semibold text-danger">{errors.qty}</span> : null}
          </div>
        )}
      </div>
      {target.kind === 'price' && target.menuPrice !== null && <span className="text-[13px] text-ink-muted">Harga menu {formatRupiah(target.menuPrice)}.</span>}
      <p className="m-0 rounded-control bg-page px-3.5 py-3 text-[13px] leading-normal text-ink-soft">
        Berlaku untuk pesanan ini saja, tidak mengubah menu. Tercatat atas nama {cashierName}.
      </p>
      <div className="flex gap-2">
        <Button variant="secondary" size="lg" className="flex-1" onClick={onClose}>
          Batal
        </Button>
        <Button type="submit" size="lg" className="flex-[2]">
          {target.kind === 'custom' ? 'Tambah ke pesanan' : target.kind === 'addon' ? 'Tambah add-on' : 'Simpan harga'}
        </Button>
      </div>
    </form>
  )
}

function StepButton({ label, icon, onClick, disabled }: { label: string; icon: 'plus' | 'minus'; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="flex size-12 flex-none cursor-pointer items-center justify-center rounded-control border border-line-strong bg-card text-ink transition-transform select-none active:scale-95 active:bg-sunken disabled:cursor-not-allowed disabled:opacity-40"
    >
      <Icon name={icon} />
    </button>
  )
}
