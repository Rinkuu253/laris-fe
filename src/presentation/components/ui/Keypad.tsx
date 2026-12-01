import type { ReactNode } from 'react'
import { cn } from '@/core/lib/cn'
import { Icon } from './Icon'

/** Kelas tombol keypad: besar (≥56px), umpan balik tekan tanpa hover. */
export const keypadKeyClass =
  'flex cursor-pointer select-none items-center justify-center rounded-control border border-line font-bold transition-[background-color,transform] active:scale-[0.97] active:bg-sunken disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100'

interface MoneyKeypadProps {
  onDigits: (d: string) => void
  onBackspace: () => void
  /** Kolom ke-4 di samping angka, mis. tombol uang cepat. */
  side?: ReactNode
  className?: string
}

/**
 * Keypad nominal untuk layar sentuh: 1-9, 000, 0, hapus.
 * Dipakai di pembayaran tunai agar keyboard sistem tidak menutupi layar.
 */
export function MoneyKeypad({ onDigits, onBackspace, side, className }: MoneyKeypadProps) {
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '000', '0', 'del']
  return (
    <div className={cn('grid gap-2', side ? 'grid-cols-[repeat(3,minmax(0,1fr))_minmax(0,1.25fr)]' : 'grid-cols-3', className)}>
      <div className="col-span-3 grid grid-cols-3 gap-2">
        {keys.map((k) => (
          <button
            key={k}
            type="button"
            aria-label={k === 'del' ? 'Hapus satu digit' : k === '000' ? 'Tiga nol' : `Angka ${k}`}
            onClick={() => (k === 'del' ? onBackspace() : onDigits(k))}
            className={cn(keypadKeyClass, 'h-14 text-[22px]', k === 'del' ? 'bg-card text-ink-soft' : 'bg-page text-ink')}
          >
            {k === 'del' ? <Icon name="backspace" size={22} /> : k}
          </button>
        ))}
      </div>
      {side ? <div className="grid auto-rows-fr gap-2">{side}</div> : null}
    </div>
  )
}
