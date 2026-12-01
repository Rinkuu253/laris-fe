import { cn } from '@/core/lib/cn'

interface SegmentedProps<T extends string> {
  value: T
  options: ReadonlyArray<{ value: T; label: string }>
  onChange: (v: T) => void
  label: string
  size?: 'sm' | 'md'
  /** Lebar penuh, opsi dibagi rata. */
  block?: boolean
}

export function Segmented<T extends string>({ value, options, onChange, label, size = 'md', block }: SegmentedProps<T>) {
  return (
    <div role="radiogroup" aria-label={label} className={cn('flex-wrap gap-1 rounded-control bg-sunken p-1', block ? 'flex w-full' : 'inline-flex')}>
      {options.map((o) => {
        const on = o.value === value
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(o.value)}
            className={cn(
              'cursor-pointer rounded-[8px] border-0 px-3.5 font-bold select-none',
              size === 'sm' ? 'h-11 text-sm' : 'h-12 text-[15px]',
              block && 'h-auto min-h-11 flex-1 px-2 py-1 leading-tight',
              on ? 'bg-card text-ink shadow-[0_1px_2px_rgba(23,20,43,0.12)]' : 'bg-transparent text-ink-soft active:bg-card/60',
            )}
          >
            {o.label}
          </button>
        )
      })}
    </div>
  )
}
