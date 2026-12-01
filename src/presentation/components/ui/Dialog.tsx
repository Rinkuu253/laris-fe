import { useEffect, useRef, type ReactNode } from 'react'
import { cn } from '@/core/lib/cn'

interface DialogProps {
  open: boolean
  onClose: () => void
  title: string
  description?: ReactNode
  children: ReactNode
  className?: string
}

/** Dialog radius 20 di atas scrim. Memakai <dialog> bawaan agar fokus dan Esc ditangani browser. */
export function Dialog({ open, onClose, title, description, children, className }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (open && !el.open) el.showModal()
    if (!open && el.open) el.close()
  }, [open])
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      aria-labelledby="dialog-title"
      className={cn(
        'm-auto max-h-[calc(100dvh-32px)] w-[calc(100%-32px)] max-w-[460px] overflow-y-auto overscroll-contain rounded-dialog border-0 bg-card p-7 text-ink backdrop:bg-[rgba(23,20,43,0.48)]',
        className,
      )}
    >
      {open ? (
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <h2 id="dialog-title" className="m-0 text-2xl font-extrabold">
              {title}
            </h2>
            {description ? <p className="m-0 text-sm leading-relaxed text-ink-muted">{description}</p> : null}
          </div>
          {children}
        </div>
      ) : null}
    </dialog>
  )
}
