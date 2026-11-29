import { cn } from '@/core/lib/cn'

interface SegmentedProps<T extends string> {
  value: T
  options: ReadonlyArray<{ value: T; label: string }>
  onChange: (v: T) => void
  label: string
  size?: 'sm' | 'md'
}

export function Segmented<T extends string>({ value, options, onChange, label, size = 'md' }: SegmentedProps<T>) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex flex-wrap gap-1 rounded-control bg-sunken p-1">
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
              'cursor-pointer rounded-[8px] border-0 px-3.5 font-bold',
              size === 'sm' ? 'h-9 text-[13px]' : 'h-10 text-[15px]',
              on ? 'bg-card text-ink shadow-[0_1px_2px_rgba(23,20,43,0.12)]' : 'bg-transparent text-ink-soft',
            )}
          >
            {o.label}
          </button>
        )
      })}
    </div>
  )
}
