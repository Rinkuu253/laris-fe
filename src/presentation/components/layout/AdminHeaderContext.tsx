import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

interface AdminHeaderSlots {
  titleSlot: HTMLDivElement | null
  actionsSlot: HTMLDivElement | null
}

const AdminHeaderContext = createContext<AdminHeaderSlots>({
  titleSlot: null,
  actionsSlot: null,
})

export const AdminHeaderProvider = AdminHeaderContext.Provider

/** Deteksi apakah layar berada pada mode PC (lg: >= 1024px) atau Tablet/Mobile (< 1024px). */
function useIsDesktopLg(): boolean {
  const [isDesktop, setIsDesktop] = useState(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return true
    return window.matchMedia('(min-width: 1024px)').matches
  })

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return
    const mq = window.matchMedia('(min-width: 1024px)')
    const onChange = (e: MediaQueryListEvent) => setIsDesktop(e.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  return isDesktop
}

export interface AdminPageHeaderProps {
  title: ReactNode
  subtitle?: ReactNode
  actions?: ReactNode
}

/**
 * Header halaman kelola yang beradaptasi otomatis antara Tablet dan PC:
 * - Tablet (< 1024px): menyatu langsung ke dalam 1 bar header atas bersama tombol ☰ dan < Kasir (persis mockup, 0 double header).
 * - PC (>= 1024px): tampil sebagai header halaman penuh di dalam area konten di bawah Topbar PC.
 */
export function AdminPageHeader({ title, subtitle, actions }: AdminPageHeaderProps) {
  const { titleSlot, actionsSlot } = useContext(AdminHeaderContext)
  const isDesktop = useIsDesktopLg()

  if (!isDesktop && titleSlot) {
    return (
      <>
        {createPortal(
          <div className="min-w-0">
            <h1 className="m-0 truncate text-[15px] leading-tight font-extrabold tracking-tight text-ink">
              {title}
            </h1>
            {subtitle && (
              <p className="m-0 truncate text-[11px] leading-tight text-ink-muted">{subtitle}</p>
            )}
          </div>,
          titleSlot,
        )}
        {actions &&
          actionsSlot &&
          createPortal(
            <div className="flex flex-none items-center gap-1.5 [&>button]:h-9 [&>button]:px-3 [&>button]:text-xs">
              {actions}
            </div>,
            actionsSlot,
          )}
      </>
    )
  }

  return (
    <header className="flex flex-none flex-wrap items-end justify-between gap-3">
      <div className="flex min-w-0 flex-col gap-0.5">
        <h1 className="m-0 text-xl font-extrabold tracking-tight lg:text-2xl">{title}</h1>
        {subtitle && <span className="text-xs text-ink-muted lg:text-sm">{subtitle}</span>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  )
}
