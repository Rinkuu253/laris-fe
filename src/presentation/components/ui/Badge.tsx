import type { ReactNode } from 'react'
import { cn } from '@/core/lib/cn'

type Tone = 'brand' | 'core' | 'neutral' | 'success' | 'warning' | 'danger'
const tones: Record<Tone, string> = {
  brand: 'bg-brand-soft text-brand-hover',
  core: 'bg-core-soft text-core',
  neutral: 'bg-sunken text-ink',
  success: 'bg-success-soft text-success',
  warning: 'bg-warning-soft text-warning',
  danger: 'bg-danger-soft text-danger',
}

/** Badge radius 6. Ungu (core) hanya untuk identitas, mis. badge peran. */
export function Badge({ tone = 'neutral', children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return <span className={cn('inline-flex items-center gap-1 rounded-badge px-2 py-0.5 text-xs font-bold', tones[tone], className)}>{children}</span>
}

export function Pill({ tone = 'neutral', dot, children }: { tone?: Tone; dot?: boolean; children: ReactNode }) {
  const dotColor: Record<Tone, string> = {
    brand: 'bg-brand',
    core: 'bg-core',
    neutral: 'bg-ink-muted',
    success: 'bg-success',
    warning: 'bg-warning-dot',
    danger: 'bg-danger',
  }
  return (
    <span className={cn('inline-flex h-8 items-center gap-2 rounded-full px-3 text-[13px] font-semibold', tones[tone])}>
      {dot ? <span className={cn('size-2 rounded-full', dotColor[tone])} aria-hidden="true" /> : null}
      {children}
    </span>
  )
}
