import { useId } from 'react'
import { cn } from '@/core/lib/cn'

export function Switch({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  const id = useId()
  return (
    <label htmlFor={id} className="flex cursor-pointer items-center justify-between gap-4 py-1">
      <span className="flex flex-col">
        <span className="text-[15px] font-semibold">{label}</span>
        {hint ? <span className="text-[13px] text-ink-muted">{hint}</span> : null}
      </span>
      <span className="relative inline-flex flex-none">
        <input id={id} type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} className="peer sr-only" />
        <span
          aria-hidden="true"
          className={cn(
            'h-7 w-12 rounded-full border transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-brand',
            checked ? 'border-brand bg-brand' : 'border-line-strong bg-sunken',
          )}
        />
        <span
          aria-hidden="true"
          className={cn('absolute top-1 size-5 rounded-full bg-white shadow transition-transform', checked ? 'translate-x-6' : 'translate-x-1')}
        />
      </span>
    </label>
  )
}
