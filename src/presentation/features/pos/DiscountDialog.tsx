import { useState } from 'react'
import { Button, Dialog, MoneyField, Segmented, TextField } from '../../components/ui'
import { appliedDiscountSchema, discountAmount, discountValueLabel, fromMaster, type AppliedDiscount, type Discount, type DiscountKind } from '@/domain/entities/discount'
import { formatRupiah } from '@/core/lib/money'
import { cn } from '@/core/lib/cn'

export type DiscountTarget =
  | { kind: 'line'; lineId: string; lineName: string; base: number; current: AppliedDiscount | null }
  | { kind: 'order'; base: number; current: AppliedDiscount | null }

interface Props {
  target: DiscountTarget | null
  /** Diskon master aktif untuk cakupan target (item atau pesanan). */
  presets: Discount[]
  cashierName: string
  onClose: () => void
  onApply: (target: DiscountTarget, d: AppliedDiscount | null) => void
}

/**
 * Pilih diskon dari daftar pemilik, atau ketik diskon manual. Semua kasir boleh (keputusan default,
 * sama seperti ubah harga), dan setiap potongan tercatat atas nama kasir.
 */
export function DiscountDialog({ target, presets, cashierName, onClose, onApply }: Props) {
  return (
    <Dialog
      open={!!target}
      onClose={onClose}
      title={target?.kind === 'order' ? 'Diskon pesanan' : 'Diskon item'}
      description={target ? (target.kind === 'order' ? `Dari jumlah ${formatRupiah(target.base)}.` : `Untuk ${target.lineName}, ${formatRupiah(target.base)}.`) : undefined}
    >
      {target && <Body key={JSON.stringify(target)} target={target} presets={presets} cashierName={cashierName} onClose={onClose} onApply={onApply} />}
    </Dialog>
  )
}

function Body({ target, presets, cashierName, onClose, onApply }: Props & { target: DiscountTarget }) {
  const manualStart = target.current && target.current.discountId === null ? target.current : null
  const [kind, setKind] = useState<DiscountKind>(manualStart?.kind ?? 'percent')
  const [value, setValue] = useState(manualStart?.value ?? 0)
  const [name, setName] = useState(manualStart?.name ?? '')
  const [error, setError] = useState<string | null>(null)

  const apply = (d: AppliedDiscount | null) => {
    onApply(target, d)
    onClose()
  }

  const submitManual = (e: React.FormEvent) => {
    e.preventDefault()
    const label = name.trim() || (kind === 'percent' ? `Diskon ${value}%` : 'Diskon')
    const r = appliedDiscountSchema.safeParse({ discountId: null, name: label, kind, value, maxAmount: null })
    if (!r.success) return setError(r.error.issues[0].message)
    if (kind === 'percent' && value > 100) return setError('Diskon persen maksimal 100')
    apply(r.data)
  }

  const cut = value > 0 ? discountAmount({ kind, value }, target.base) : 0

  return (
    <div className="flex flex-col gap-4">
      {presets.length > 0 && (
        <div className="flex flex-col gap-2">
          <span className="text-sm font-semibold">Diskon tersedia</span>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {presets.map((p) => {
              const on = target.current?.discountId === p.id
              return (
                <button
                  key={p.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => apply(fromMaster(p))}
                  className={cn(
                    'flex min-h-[64px] cursor-pointer flex-col items-start justify-center gap-0.5 rounded-control border-2 px-3.5 py-2 text-left select-none active:scale-[0.98]',
                    on ? 'border-brand bg-brand-soft' : 'border-line bg-card active:bg-sunken',
                  )}
                >
                  <span className="text-[15px] font-extrabold text-ink">{p.name}</span>
                  <span className="text-[13px] text-ink-soft">
                    {p.kind === 'percent'
                      ? `${discountValueLabel(p, formatRupiah)}${p.maxAmount !== null ? ` maks ${formatRupiah(p.maxAmount)}` : ''} · potong ${formatRupiah(discountAmount(p, target.base))}`
                      : `Potong ${formatRupiah(discountAmount(p, target.base))}`}
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      )}

      <form onSubmit={submitManual} className="flex flex-col gap-3" noValidate>
        <span className="text-sm font-semibold">{presets.length ? 'Atau diskon manual' : 'Diskon manual'}</span>
        <Segmented<DiscountKind>
          block
          size="sm"
          label="Jenis diskon manual"
          value={kind}
          options={[
            { value: 'percent', label: 'Persen' },
            { value: 'amount', label: 'Rupiah' },
          ]}
          onChange={(k) => {
            setKind(k)
            setValue(0)
            setError(null)
          }}
        />
        <div className="flex flex-wrap gap-3">
          {kind === 'percent' ? (
            <TextField
              wrapperClassName="flex-[1_1_120px]"
              label="Persen (%)"
              inputMode="numeric"
              value={value ? String(value) : ''}
              onChange={(e) => setValue(Math.min(100, parseInt(e.target.value.replace(/\D/g, ''), 10) || 0))}
            />
          ) : (
            <div className="flex-[1_1_160px]">
              <MoneyField label="Potongan" value={value} onValueChange={setValue} />
            </div>
          )}
          <TextField wrapperClassName="flex-[2_1_180px]" label="Keterangan (tercetak di struk)" placeholder="Mis. Teman pemilik" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />
        </div>
        {error && <span className="text-[13px] font-semibold text-danger">{error}</span>}
        <p className="m-0 rounded-control bg-page px-3.5 py-3 text-[13px] leading-normal text-ink-soft">
          {cut > 0 ? `Potong ${formatRupiah(cut)}. ` : ''}Tercatat atas nama {cashierName}.
        </p>
        <div className="flex flex-wrap gap-2">
          {target.current ? (
            <Button variant="danger" size="lg" className="flex-1" onClick={() => apply(null)}>
              Hapus diskon
            </Button>
          ) : (
            <Button variant="secondary" size="lg" className="flex-1" onClick={onClose}>
              Batal
            </Button>
          )}
          <Button type="submit" size="lg" className="flex-[2]" disabled={value <= 0}>
            Pakai diskon manual
          </Button>
        </div>
      </form>
    </div>
  )
}
