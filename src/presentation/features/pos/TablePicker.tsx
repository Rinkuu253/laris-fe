import { useState } from 'react'
import { Dialog, Icon, TextField } from '../../components/ui'
import type { DiningTable } from '@/domain/entities/table'
import { cn } from '@/core/lib/cn'

/**
 * Pilih meja untuk pesanan makan di sini. Bila pemilik belum mengisi daftar meja,
 * kasir mengetik nomor meja bebas. Nama meja disalin ke order.table.
 */
export function TablePicker({ tables, value, onChange }: { tables: DiningTable[]; value: string | null; onChange: (t: string | null) => void }) {
  const [open, setOpen] = useState(false)

  if (tables.length === 0) {
    return (
      <TextField
        label="Nomor meja (opsional)"
        placeholder="Mis. 5"
        value={value ?? ''}
        maxLength={20}
        onChange={(e) => onChange(e.target.value.trim() ? e.target.value : null)}
        onBlur={(e) => onChange(e.target.value.trim() || null)}
      />
    )
  }

  const areas = [...new Set(tables.map((t) => t.area ?? ''))]
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex min-h-12 w-full cursor-pointer items-center justify-between gap-2 rounded-control border border-line-strong bg-card px-3.5 text-left active:bg-sunken"
      >
        <span className="flex flex-col">
          <span className="text-[13px] font-semibold text-ink-soft">Meja</span>
          <span className={cn('text-[15px] font-bold', !value && 'text-ink-muted')}>{value ?? 'Pilih meja (opsional)'}</span>
        </span>
        <Icon name="table" className="text-ink-muted" />
      </button>
      <Dialog open={open} onClose={() => setOpen(false)} title="Pilih meja" className="max-w-[560px]">
        <div className="flex flex-col gap-4">
          {areas.map((area) => (
            <div key={area || '-'} className="flex flex-col gap-2">
              {areas.length > 1 && <span className="text-[13px] font-semibold text-ink-soft">{area || 'Lainnya'}</span>}
              <div className="grid grid-cols-[repeat(auto-fill,minmax(88px,1fr))] gap-2" role="radiogroup" aria-label={area ? `Meja ${area}` : 'Meja'}>
                {tables
                  .filter((t) => (t.area ?? '') === area)
                  .map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      role="radio"
                      aria-checked={value === t.name}
                      onClick={() => {
                        onChange(t.name)
                        setOpen(false)
                      }}
                      className={cn(
                        'flex h-14 cursor-pointer items-center justify-center rounded-control border-2 px-2 text-base font-extrabold select-none active:scale-[0.98]',
                        value === t.name ? 'border-brand bg-brand-soft text-ink' : 'border-line bg-card text-ink active:bg-sunken',
                      )}
                    >
                      {t.name}
                    </button>
                  ))}
              </div>
            </div>
          ))}
          <button
            type="button"
            onClick={() => {
              onChange(null)
              setOpen(false)
            }}
            className="h-12 cursor-pointer rounded-control border border-line bg-card text-[15px] font-bold text-ink-soft active:bg-sunken"
          >
            Tanpa meja
          </button>
        </div>
      </Dialog>
    </>
  )
}
