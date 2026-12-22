import { useEffect, useRef, useState } from 'react'
import { Button, Dialog, Icon, TextField } from '../../components/ui'
import { formatPlain, formatRupiah } from '@/core/lib/money'
import { cn } from '@/core/lib/cn'
import { useNumpadKeys } from '../../hooks/useNumpadKeys'

interface Props {
  onAddManual: (input: { name: string; price: number; note: string | null }) => void
}

/**
 * Tab Manual ala QASIR:
 * - Layar angka besar di atas
 * - Grid kalkulator 4x4 (1-9, 0, 000, C, hapus 1 digit, dan tombol tinggi Tambah Keranjang+)
 * - Keyboard fisik/numpad: angka, Backspace, Delete atau C, Enter = tambah
 * - Setelah tekan Keranjang+, muncul pop-up input Nama produk & Deskripsi / catatan
 */
export function ManualKeypad({ onAddManual }: Props) {
  const [raw, setRaw] = useState('0')
  const [modalOpen, setModalOpen] = useState(false)
  const [name, setName] = useState('')
  const [note, setNote] = useState('')
  const nameRef = useRef<HTMLInputElement>(null)

  const amount = parseInt(raw, 10) || 0
  const canAdd = amount > 0

  useEffect(() => {
    if (modalOpen) setTimeout(() => nameRef.current?.focus(), 40)
  }, [modalOpen])

  const press = (k: string) => {
    if (k === 'C') return setRaw('0')
    if (k === 'back') return setRaw((prev) => (prev.length <= 1 ? '0' : prev.slice(0, -1)))
    if (k === 'add') {
      if (!canAdd) return
      setName('')
      setNote('')
      setModalOpen(true)
      return
    }
    setRaw((prev) => {
      const next = prev === '0' ? (k === '0' || k === '000' ? '0' : k) : prev + k
      return next.length <= 9 ? next : prev
    })
  }

  useNumpadKeys({
    onDigit: press,
    onBackspace: () => press('back'),
    onClear: () => press('C'),
    onEnter: () => {
      press('add')
      return canAdd
    },
  })

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!canAdd) return
    onAddManual({
      name: name.trim() || 'Item Manual',
      price: amount,
      note: note.trim() || null,
    })
    setRaw('0')
    setModalOpen(false)
  }

  const keyBtn =
    'flex cursor-pointer items-center justify-center rounded-card border border-line bg-card text-xl font-extrabold text-ink transition select-none hover:bg-page active:scale-[0.98] active:bg-sunken'

  return (
    <>
      <div className="flex min-h-[340px] flex-1 flex-col gap-2.5 pb-1">
        <div className="flex h-[68px] flex-none items-center justify-between rounded-card bg-sunken px-5">
          <span className="text-sm font-bold text-ink-muted">Rp</span>
          <span className="text-[32px] font-extrabold tracking-tight text-ink tabular-nums">
            {amount === 0 ? '0' : formatPlain(amount)}
          </span>
        </div>

        <div className="grid min-h-0 flex-1 grid-cols-4 grid-rows-4 gap-2.5">
          <button type="button" onClick={() => press('1')} className={keyBtn}>
            1
          </button>
          <button type="button" onClick={() => press('2')} className={keyBtn}>
            2
          </button>
          <button type="button" onClick={() => press('3')} className={keyBtn}>
            3
          </button>
          <button
            type="button"
            aria-label="Hapus satu digit"
            onClick={() => press('back')}
            className="flex cursor-pointer items-center justify-center rounded-card border-0 bg-sunken text-ink-soft transition select-none hover:bg-line active:scale-[0.98]"
          >
            <Icon name="backspace" size={24} />
          </button>

          <button type="button" onClick={() => press('4')} className={keyBtn}>
            4
          </button>
          <button type="button" onClick={() => press('5')} className={keyBtn}>
            5
          </button>
          <button type="button" onClick={() => press('6')} className={keyBtn}>
            6
          </button>
          <button
            type="button"
            disabled={!canAdd}
            aria-label="Tambahkan item manual ke keranjang"
            onClick={() => press('add')}
            className={cn(
              'row-span-3 flex flex-col items-center justify-center gap-1.5 rounded-card border-0 transition select-none',
              canAdd
                ? 'cursor-pointer bg-brand text-white hover:bg-brand-hover active:scale-[0.98]'
                : 'cursor-not-allowed bg-sunken text-ink-muted opacity-65',
            )}
          >
            <Icon name="cartPlus" size={30} />
            {canAdd && <span className="text-xs font-extrabold">Tambah</span>}
          </button>

          <button type="button" onClick={() => press('7')} className={keyBtn}>
            7
          </button>
          <button type="button" onClick={() => press('8')} className={keyBtn}>
            8
          </button>
          <button type="button" onClick={() => press('9')} className={keyBtn}>
            9
          </button>

          <button type="button" onClick={() => press('0')} className={keyBtn}>
            0
          </button>
          <button type="button" onClick={() => press('000')} className={keyBtn}>
            000
          </button>
          <button
            type="button"
            onClick={() => press('C')}
            className={cn(keyBtn, 'hover:bg-danger-soft hover:text-danger')}
          >
            C
          </button>
        </div>
      </div>

      <Dialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Detail produk manual"
        description={`Harga: ${formatRupiah(amount)}`}
        className="max-w-[440px]"
      >
        <form onSubmit={submit} className="flex flex-col gap-3.5">
          <TextField
            ref={nameRef}
            label="Nama produk"
            placeholder="Mis. Extra Espresso, Kue Custom..."
            value={name}
            maxLength={40}
            onChange={(e) => setName(e.target.value)}
          />
          <div className="flex flex-col gap-1.5">
            <label htmlFor="manual-item-desc" className="text-sm font-semibold text-ink">
              Deskripsi / catatan (opsional)
            </label>
            <textarea
              id="manual-item-desc"
              rows={2}
              maxLength={80}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Mis. Es dipisah, bungkus terpisah..."
              className="w-full resize-none rounded-control border border-line-strong bg-card px-3.5 py-2.5 text-sm text-ink outline-none focus:border-brand"
            />
          </div>
          <div className="flex gap-2 pt-1">
            <Button variant="secondary" size="lg" className="flex-1" onClick={() => setModalOpen(false)}>
              Batal
            </Button>
            <Button type="submit" size="lg" className="flex-[2]">
              + Tambah ke Keranjang
            </Button>
          </div>
        </form>
      </Dialog>
    </>
  )
}
