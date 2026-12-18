import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { LogoMark } from '../../components/brand/Logo'
import { Icon, type IconName } from '../../components/ui'
import { groupForPath, ownerNavTree, type OwnerNavGroup } from '../../components/layout/owner-nav'
import { useCashierStore } from '../../stores/cashier-store'
import { useSessionStore } from '../../stores/session-store'
import { usePrefsStore, type Lang, type ThemePref } from '../../stores/prefs-store'
import { canAccessAdminRoute, canEditReceiptSettings, roleLabel } from '@/domain/entities/employee'
import { useT } from '../../i18n/useT'
import { cn } from '@/core/lib/cn'

const themeOptions: Array<{ value: ThemePref; icon: IconName; label: 'top.theme.system' | 'top.theme.light' | 'top.theme.dark' }> = [
  { value: 'system', icon: 'monitor', label: 'top.theme.system' },
  { value: 'light', icon: 'sun', label: 'top.theme.light' },
  { value: 'dark', icon: 'moon', label: 'top.theme.dark' },
]

interface Props {
  open: boolean
  onClose: () => void
}

/**
 * Drawer navigasi gelap khas Laris (#17142B) untuk layar kasir & tablet:
 * - Tanpa blok Status Perangkat
 * - Dropdown tema 3 pilihan tepat di samping profil outlet
 * - Menu KELOLA dengan grup accordion 1-grup-aktif (Laporan, Produk, Layanan), difilter otomatis sesuai hak akses
 */
export function PosDrawer({ open, onClose }: Props) {
  const navigate = useNavigate()
  const location = useLocation()
  const t = useT()
  const tenant = useSessionStore((s) => s.auth?.tenant.name ?? 'Laris')
  const cashier = useCashierStore((s) => s.cashier)
  const isPlatformAdmin = useSessionStore((s) => !!s.auth?.owner.isPlatformAdmin)
  const { theme, setTheme, lang, setLang } = usePrefsStore()
  const [themeOpen, setThemeOpen] = useState(false)
  const [openGroup, setOpenGroup] = useState<OwnerNavGroup['id'] | null>(() => groupForPath(location.pathname) ?? 'reports')
  const themeRef = useRef<HTMLDivElement>(null)

  const handleClose = () => {
    setThemeOpen(false)
    onClose()
  }

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (themeOpen) setThemeOpen(false)
        else {
          setThemeOpen(false)
          onClose()
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, themeOpen, onClose])

  useEffect(() => {
    if (!themeOpen) return
    const onDown = (e: PointerEvent) => {
      if (!themeRef.current?.contains(e.target as Node)) setThemeOpen(false)
    }
    document.addEventListener('pointerdown', onDown)
    return () => document.removeEventListener('pointerdown', onDown)
  }, [themeOpen])

  if (!open) return null

  const currentPath = location.pathname.replace(/\/$/, '') || '/kasir'
  const activeTheme = themeOptions.find((x) => x.value === theme) ?? themeOptions[0]
  const hasAnyManageAccess = ownerNavTree.some((node) =>
    node.kind === 'item'
      ? canAccessAdminRoute(cashier?.role, node.to)
      : node.children.some((ch) => canAccessAdminRoute(cashier?.role, ch.to)),
  )

  const go = (to: string) => {
    handleClose()
    navigate(to)
  }

  const toggleGroup = (id: OwnerNavGroup['id']) => {
    setOpenGroup((cur) => (cur === id ? null : id))
  }

  return (
    <div className="fixed inset-0 z-50 flex">
      <div className="fixed inset-0 bg-[#17142B]/55" onClick={handleClose} aria-hidden="true" />
      <aside
        aria-label="Menu navigasi"
        className="relative z-10 flex h-full w-[276px] max-w-[85vw] flex-col bg-sidebar text-on-brand-surface shadow-2xl"
      >
        <div className="flex h-14 flex-none items-center justify-between gap-2 border-b border-white/10 px-4 pt-[env(safe-area-inset-top)]">
          <div className="flex min-w-0 items-center gap-2.5">
            <LogoMark size={24} tone="dark" />
            <div className="min-w-0">
              <div className="truncate text-sm font-extrabold leading-tight text-on-brand-surface">{tenant}</div>
              <div className="truncate text-[11px] text-on-brand-surface-muted">
                {cashier ? `${cashier.name} · ${roleLabel[cashier.role]}` : 'Kasir'}
              </div>
            </div>
          </div>

          <div className="flex flex-none items-center gap-1">
            {/* Dropdown Tema 3 Opsi tepat di samping profil outlet */}
            <div ref={themeRef} className="relative">
              <button
                type="button"
                aria-haspopup="listbox"
                aria-expanded={themeOpen}
                aria-label={`${t('top.theme')}: ${t(activeTheme.label)}`}
                title={`${t('top.theme')}: ${t(activeTheme.label)}`}
                onClick={() => setThemeOpen((v) => !v)}
                className="flex size-9 cursor-pointer items-center justify-center rounded-control border-0 bg-transparent text-on-brand-surface-muted hover:bg-white/10 hover:text-white active:bg-white/15"
              >
                <Icon name={activeTheme.icon} size={18} />
              </button>
              {themeOpen && (
                <div
                  role="listbox"
                  className="absolute top-[calc(100%+6px)] right-0 z-30 flex w-48 flex-col gap-0.5 rounded-card border border-white/15 bg-sidebar-raised p-1.5 text-on-brand-surface shadow-2xl"
                >
                  <span className="px-2.5 pt-1 pb-0.5 text-[11px] font-bold tracking-wider text-on-brand-surface-muted uppercase">
                    {t('top.theme')}
                  </span>
                  {themeOptions.map((opt) => {
                    const active = opt.value === theme
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        role="option"
                        aria-selected={active}
                        onClick={() => {
                          setTheme(opt.value)
                          setThemeOpen(false)
                        }}
                        className={cn(
                          'flex h-10 w-full cursor-pointer items-center justify-between gap-2 rounded-control border-0 px-2.5 text-left text-xs font-bold transition',
                          active ? 'bg-core text-white' : 'bg-transparent text-on-brand-surface hover:bg-white/10',
                        )}
                      >
                        <span className="flex items-center gap-2">
                          <Icon name={opt.icon} size={15} />
                          <span>{t(opt.label)}</span>
                        </span>
                        {active && <Icon name="check" size={14} />}
                      </button>
                    )
                  })}
                </div>
              )}
            </div>

            <button
              type="button"
              aria-label="Tutup menu"
              onClick={handleClose}
              className="flex size-9 cursor-pointer items-center justify-center rounded-control border-0 bg-transparent text-on-brand-surface-muted hover:bg-white/10 hover:text-white"
            >
              <Icon name="x" size={18} />
            </button>
          </div>
        </div>

        <nav className="scroll-touch scrollbar-sidebar flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto py-3 pr-1.5 pl-3">
          <button
            type="button"
            onClick={() => go('/kasir')}
            className={cn(
              'flex h-10 w-full flex-none cursor-pointer items-center gap-3 rounded-control border-0 px-3 text-left text-[14px] transition',
              currentPath === '/kasir'
                ? 'bg-core font-bold text-white'
                : 'bg-transparent font-semibold text-on-brand-surface hover:bg-white/10 hover:text-white',
            )}
          >
            <Icon name="cashier" size={18} />
            <span>{t('role.kasir')}</span>
          </button>

          {hasAnyManageAccess && (
            <>
              <span className="flex-none px-3 pt-3 pb-1 text-[11px] font-bold tracking-[0.08em] text-on-brand-surface-muted uppercase">
                {t('nav.section.manage')}
              </span>
              {ownerNavTree.map((node) => {
                if (node.kind === 'item') {
                  if (!canAccessAdminRoute(cashier?.role, node.to)) return null
                  if (node.platformAdmin && !isPlatformAdmin) return null
                  const isActive = currentPath === node.to
                  const printerOnly = node.to === '/admin/struk' && !canEditReceiptSettings(cashier?.role)
                  return (
                    <button
                      key={node.to}
                      type="button"
                      onClick={() => go(node.to)}
                      className={cn(
                        'flex h-10 w-full flex-none cursor-pointer items-center justify-between gap-2 rounded-control border-0 px-3 text-left text-[14px] transition',
                        isActive
                          ? 'bg-core font-bold text-white'
                          : 'bg-transparent font-semibold text-on-brand-surface hover:bg-white/10 hover:text-white',
                      )}
                    >
                      <span className="flex min-w-0 items-center gap-3">
                        <Icon name={node.icon} size={17} className="flex-none" />
                        <span className="truncate">{t(node.label)}</span>
                      </span>
                      {printerOnly && (
                        <span className="flex-none rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-bold text-core-on-surface">
                          Printer
                        </span>
                      )}
                    </button>
                  )
                }

                const visibleChildren = node.children.filter((ch) => canAccessAdminRoute(cashier?.role, ch.to))
                if (visibleChildren.length === 0) return null
                const hasActiveChild = visibleChildren.some((ch) => ch.to === currentPath)
                const isOpen = openGroup === node.id

                return (
                  <div key={node.id} className="flex flex-none flex-col gap-0.5">
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => toggleGroup(node.id)}
                      className={cn(
                        'flex h-10 w-full flex-none cursor-pointer items-center justify-between gap-2 rounded-control border-0 px-3 text-left text-[14px] transition',
                        hasActiveChild
                          ? 'bg-white/10 font-bold text-core-on-surface'
                          : 'bg-transparent font-semibold text-on-brand-surface hover:bg-white/10 hover:text-white',
                      )}
                    >
                      <span className="flex min-w-0 items-center gap-3">
                        <Icon name={node.icon} size={17} className="flex-none" />
                        <span className="truncate">{t(node.label)}</span>
                      </span>
                      <Icon
                        name="chevronDown"
                        size={15}
                        className={cn('flex-none transition-transform', isOpen && 'rotate-180')}
                      />
                    </button>
                    {isOpen && (
                      <div className="flex flex-none flex-col gap-0.5 py-0.5 pr-1 pl-8">
                        {visibleChildren.map((ch) => {
                          const active = currentPath === ch.to
                          return (
                            <button
                              key={ch.to}
                              type="button"
                              onClick={() => go(ch.to)}
                              className={cn(
                                'flex h-9 w-full flex-none cursor-pointer items-center rounded-control border-0 px-3 text-left text-[13px] transition',
                                active
                                  ? 'bg-core font-bold text-white'
                                  : 'bg-transparent font-medium text-on-brand-surface-muted hover:bg-white/10 hover:text-white',
                              )}
                            >
                              <span className="truncate">{t(ch.label)}</span>
                            </button>
                          )
                        })}
                      </div>
                    )}
                  </div>
                )
              })}
            </>
          )}
        </nav>

        {/* Footer Drawer: Pilihan Bahasa (ID | EN) & Kunci/Ganti Pengguna */}
        <div className="flex flex-none flex-col gap-2 border-t border-white/10 p-3 pb-[max(12px,env(safe-area-inset-bottom))]">
          <div className="flex items-center justify-between gap-2 px-1">
            <span className="flex items-center gap-2 text-xs font-semibold text-on-brand-surface-muted">
              <Icon name="globe" size={15} />
              <span>{t('top.language')}</span>
            </span>
            <div
              role="radiogroup"
              aria-label={t('top.language')}
              className="flex h-8 items-center gap-0.5 rounded-control bg-white/10 p-0.5"
            >
              {(['id', 'en'] as Lang[]).map((l) => (
                <button
                  key={l}
                  type="button"
                  role="radio"
                  aria-checked={lang === l}
                  onClick={() => setLang(l)}
                  className={cn(
                    'h-7 min-w-9 cursor-pointer rounded-[7px] border-0 px-2 text-[11px] font-extrabold uppercase transition',
                    lang === l ? 'bg-core text-white shadow-sm' : 'bg-transparent text-on-brand-surface-muted hover:text-white',
                  )}
                >
                  {l}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              handleClose()
              navigate('/pin', { replace: true, state: { lock: true } })
            }}
            className="flex h-9 w-full cursor-pointer items-center justify-center gap-2 rounded-control border border-white/12 bg-white/6 px-3 text-xs font-bold text-on-brand-surface transition hover:bg-white/12 active:bg-white/15"
          >
            <Icon name="lock" size={14} />
            <span>{t('top.lock')}</span>
          </button>
        </div>
      </aside>
    </div>
  )
}
