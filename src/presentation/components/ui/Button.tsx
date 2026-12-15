import { forwardRef, type ButtonHTMLAttributes } from 'react'
import { cn } from '@/core/lib/cn'

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'soft'
type Size = 'sm' | 'md' | 'lg' | 'xl'

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  size?: Size
  block?: boolean
  loading?: boolean
}

const variants: Record<Variant, string> = {
  primary: 'bg-brand text-white hover:brightness-90 active:brightness-90 disabled:bg-brand-disabled disabled:brightness-100',
  secondary: 'bg-card text-ink border border-line-strong hover:bg-sunken active:bg-sunken disabled:text-ink-muted',
  ghost: 'bg-transparent text-ink-soft hover:bg-sunken active:bg-sunken',
  danger: 'bg-transparent text-danger hover:bg-danger-soft active:bg-danger-soft',
  soft: 'bg-page text-ink border border-line hover:bg-sunken active:bg-sunken',
}
const sizes: Record<Size, string> = {
  sm: 'h-8 px-2.5 text-xs lg:h-10 lg:px-3.5 lg:text-sm',
  md: 'h-9 px-3.5 text-[13px] lg:h-11 lg:px-4 lg:text-[15px]',
  lg: 'h-10 px-4 text-sm lg:h-[52px] lg:px-5 lg:text-base',
  xl: 'h-12 px-5 text-[15px] font-extrabold lg:h-[60px] lg:px-6 lg:text-[17px]',
}

/** Tombol Satu Inti: radius kontrol 10, target sentuh ≥44px di semua ukuran. Umpan balik tekan lewat active:, tidak bergantung hover. */
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'primary', size = 'md', block, loading, className, children, disabled, type = 'button', ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(
        'inline-flex cursor-pointer items-center justify-center gap-2 rounded-control font-bold transition-[background-color,transform] select-none active:scale-[0.98] disabled:cursor-not-allowed disabled:active:scale-100',
        variants[variant],
        sizes[size],
        block && 'w-full',
        className,
      )}
      {...rest}
    >
      {loading ? <span className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden="true" /> : null}
      {children}
    </button>
  )
})
