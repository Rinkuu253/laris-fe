import { cn } from '@/core/lib/cn'

interface LogoMarkProps {
  size?: number
  /** "light" untuk latar putih, "dark" untuk surface-brand. */
  tone?: 'light' | 'dark'
  className?: string
}

/** Mark Laris: tiga modul biru naik + satu inti ungu (aturan Kincir). */
export function LogoMark({ size = 32, tone = 'light', className }: LogoMarkProps) {
  // Nada terang mengikuti token tema, jadi mark tetap terbaca di mode gelap.
  const mod = tone === 'dark' ? '#8FB0E8' : 'var(--color-logo-module)'
  const core = tone === 'dark' ? '#C3A3E6' : 'var(--color-logo-core)'
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true" className={cn('flex-none', className)}>
      <rect x="0" y="54" width="26" height="46" rx="7.56" fill={mod} />
      <rect x="37" y="30" width="26" height="70" rx="7.56" fill={mod} />
      <rect x="74" y="38" width="26" height="62" rx="7.56" fill={mod} />
      <circle cx="87" cy="14" r="13" fill={core} />
    </svg>
  )
}

export function Logo({ tone = 'light', size = 34 }: { tone?: 'light' | 'dark'; size?: number }) {
  return (
    <span className="inline-flex items-center gap-3" aria-label="Laris">
      <LogoMark size={size} tone={tone} />
      <span
        className={cn('font-wordmark text-[22px] font-bold tracking-[0.04em]', tone === 'dark' ? 'text-on-brand-surface' : 'text-ink')}
        aria-hidden="true"
      >
        LARIS
      </span>
    </span>
  )
}
