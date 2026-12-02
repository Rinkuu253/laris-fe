import { forwardRef, useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react'
import { cn } from '@/core/lib/cn'

const control =
  'w-full rounded-control border border-line-strong bg-card px-3.5 font-medium text-ink placeholder:text-ink-muted focus:outline-2 focus:outline-brand focus:outline-offset-1 disabled:bg-sunken'

interface FieldShellProps {
  label: ReactNode
  error?: string
  hint?: ReactNode
  className?: string
  children: (id: string, describedBy: string | undefined) => ReactNode
}

function FieldShell({ label, error, hint, className, children }: FieldShellProps) {
  const id = useId()
  const descId = error || hint ? `${id}-desc` : undefined
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <label htmlFor={id} className="text-sm font-semibold text-ink">
        {label}
      </label>
      {children(id, descId)}
      {error ? (
        <span id={descId} className="text-[13px] font-semibold text-danger">
          {error}
        </span>
      ) : hint ? (
        <span id={descId} className="text-[13px] text-ink-muted">
          {hint}
        </span>
      ) : null}
    </div>
  )
}

export interface TextFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: ReactNode
  error?: string
  hint?: ReactNode
  wrapperClassName?: string
}

export const TextField = forwardRef<HTMLInputElement, TextFieldProps>(function TextField(
  { label, error, hint, wrapperClassName, className, ...rest },
  ref,
) {
  return (
    <FieldShell label={label} error={error} hint={hint} className={wrapperClassName}>
      {(id, desc) => (
        <input
          ref={ref}
          id={id}
          aria-invalid={!!error || undefined}
          aria-describedby={desc}
          className={cn(control, 'h-12', error && 'border-danger', className)}
          {...rest}
        />
      )}
    </FieldShell>
  )
})

export interface MoneyFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> {
  label: ReactNode
  value: number
  onValueChange: (v: number) => void
  error?: string
  hint?: ReactNode
  large?: boolean
}

/** Input rupiah: tampil "22.000", nilai bilangan bulat. */
export function MoneyField({ label, value, onValueChange, error, hint, large, className, ...rest }: MoneyFieldProps) {
  return (
    <FieldShell label={label} error={error} hint={hint}>
      {(id, desc) => (
        <span
          className={cn(
            'flex items-center gap-2 rounded-control border bg-card px-4 focus-within:outline-2 focus-within:outline-brand',
            large ? 'h-16 border-2 border-brand' : 'h-12 border-line-strong',
            error && 'border-danger',
          )}
        >
          <span className={cn('font-bold text-ink-muted', large && 'text-lg')}>Rp</span>
          <input
            id={id}
            inputMode="numeric"
            autoComplete="off"
            aria-invalid={!!error || undefined}
            aria-describedby={desc}
            value={value ? value.toLocaleString('id-ID') : ''}
            onChange={(e) => onValueChange(parseInt(e.target.value.replace(/\D/g, '') || '0', 10))}
            className={cn('min-w-0 flex-1 border-0 bg-transparent font-extrabold outline-none', large ? 'text-[30px]' : 'text-lg', className)}
            {...rest}
          />
        </span>
      )}
    </FieldShell>
  )
}

export interface TextAreaFieldProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label: ReactNode
  error?: string
  hint?: ReactNode
}

export function TextAreaField({ label, error, hint, className, ...rest }: TextAreaFieldProps) {
  return (
    <FieldShell label={label} error={error} hint={hint}>
      {(id, desc) => (
        <textarea id={id} aria-describedby={desc} className={cn(control, 'min-h-20 py-3', className)} {...rest} />
      )}
    </FieldShell>
  )
}

export interface SelectFieldProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label: ReactNode
  error?: string
  wrapperClassName?: string
}

export function SelectField({ label, error, className, wrapperClassName, children, ...rest }: SelectFieldProps) {
  return (
    <FieldShell label={label} error={error} className={wrapperClassName}>
      {(id, desc) => (
        <select id={id} aria-describedby={desc} className={cn(control, 'h-12', className)} {...rest}>
          {children}
        </select>
      )}
    </FieldShell>
  )
}
