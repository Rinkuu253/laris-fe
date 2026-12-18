import { useEffect, useMemo, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { Logo } from '../brand/Logo'
import { Icon } from '../ui'
import { cn } from '@/core/lib/cn'
import { useSessionStore } from '../../stores/session-store'
import { invitationApi } from '@/data/repositories/invitation-api'
import { useCashierStore } from '../../stores/cashier-store'
import { canAccessAdminRoute, canEditReceiptSettings } from '@/domain/entities/employee'
import { useT } from '../../i18n/useT'
import { Topbar } from './Topbar'
import { AdminHeaderProvider } from './AdminHeaderContext'
import { groupForPath, ownerNavTree, type OwnerNavGroup } from './owner-nav'
import { PosDrawer } from '../../features/pos/PosDrawer'

/**
 * Kerangka halaman kelola (/admin/*):
 * - PC (lg+): sidebar gelap tetap di kiri dengan grup accordion 1-grup-aktif (Laporan, Produk, Layanan).
 * - Tablet / layar < lg: drawer gelap lewat tombol ☰ di Topbar, agar tabel & form mendapat lebar penuh 100%.
 */
export function OwnerLayout() {
  const tenant = useSessionStore((s) => s.auth?.tenant)
  const role = useCashierStore((s) => s.cashier?.role)
  const isPlatformAdmin = useSessionStore((s) => !!s.auth?.owner.isPlatformAdmin)
  // Segarkan data akun (mis. isPlatformAdmin) untuk sesi yang tersimpan sebelum fitur undangan.
  useEffect(() => {
    if (useSessionStore.getState().mode !== 'api') return
    invitationApi
      .me()
      .then(({ owner }) => {
        const a = useSessionStore.getState().auth
        if (a && a.owner.id === owner.id) useSessionStore.getState().setAuth({ ...a, owner })
      })
      .catch(() => undefined)
  }, [])
  const t = useT()
  const location = useLocation()
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [openGroup, setOpenGroup] = useState<OwnerNavGroup['id'] | null>(() => groupForPath(location.pathname) ?? 'reports')
  const [titleSlot, setTitleSlot] = useState<HTMLDivElement | null>(null)
  const [actionsSlot, setActionsSlot] = useState<HTMLDivElement | null>(null)
  const headerSlots = useMemo(() => ({ titleSlot, actionsSlot }), [titleSlot, actionsSlot])

  const currentPath = location.pathname.replace(/\/$/, '') || '/admin'

  const toggleGroup = (id: OwnerNavGroup['id']) => {
    setOpenGroup((cur) => (cur === id ? null : id))
  }

  return (
    <div className="flex min-h-dvh flex-col bg-page lg:flex-row">
      {/* Sidebar tetap hanya untuk PC (lg+); di tablet menggunakan drawer ☰ agar tabel leluasa */}
      {/* Logo dan "Buka kasir" tetap di tempat; hanya daftar menu yang bergulir dengan scrollbar tipis. */}
      <aside className="hidden flex-col bg-sidebar text-on-brand-surface lg:sticky lg:top-0 lg:flex lg:h-dvh lg:w-64 lg:flex-none">
        <div className="flex flex-none flex-col gap-1 px-5 pt-5 pb-4">
          <Logo tone="dark" size={30} />
          <span className="truncate text-sm text-on-brand-surface-muted">{tenant?.name}</span>
        </div>

        <nav
          aria-label={t('nav.section.manage')}
          className="scrollbar-sidebar flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto overscroll-contain pr-1.5 pb-3 pl-4"
        >
          <span className="px-3 pb-1 text-[11px] font-bold tracking-[0.08em] text-on-brand-surface-muted uppercase">
            {t('nav.section.manage')}
          </span>
          <div className="flex flex-col gap-1">
            {ownerNavTree.map((node) => {
              if (node.kind === 'item') {
                if (!canAccessAdminRoute(role, node.to)) return null
                if (node.platformAdmin && !isPlatformAdmin) return null
                const printerOnly = node.to === '/admin/struk' && !canEditReceiptSettings(role)
                return (
                  <NavLink
                    key={node.to}
                    to={node.to}
                    end
                    className={({ isActive }) =>
                      cn(
                        'flex h-10 flex-none items-center justify-between gap-2 rounded-control px-3 text-[14px] font-semibold no-underline transition',
                        isActive
                          ? 'bg-core font-bold text-white'
                          : 'text-on-brand-surface hover:bg-white/7 hover:text-white active:bg-white/7',
                      )
                    }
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
                  </NavLink>
                )
              }

              const visibleChildren = node.children.filter((ch) => canAccessAdminRoute(role, ch.to))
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
                        : 'bg-transparent font-semibold text-on-brand-surface hover:bg-white/7 hover:text-white',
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
                      {visibleChildren.map((ch) => (
                        <NavLink
                          key={ch.to}
                          to={ch.to}
                          end
                          className={({ isActive }) =>
                            cn(
                              'flex h-9 flex-none items-center rounded-control px-3 text-[13px] no-underline transition',
                              isActive
                                ? 'bg-core font-bold text-white'
                                : 'font-medium text-on-brand-surface-muted hover:bg-white/10 hover:text-white',
                            )
                          }
                        >
                          <span className="truncate">{t(ch.label)}</span>
                        </NavLink>
                      ))}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </nav>

        <div className="flex flex-none flex-col gap-3 border-t border-white/10 px-4 pt-4 pb-5">
          <NavLink
            to="/kasir"
            className="flex items-center gap-3 rounded-card border border-white/10 bg-white/5 p-3 text-on-brand-surface no-underline hover:bg-white/10 hover:text-white active:bg-white/10"
          >
            <span className="flex size-10 flex-none items-center justify-center rounded-control bg-brand text-white">
              <Icon name="cashier" />
            </span>
            <span className="flex min-w-0 flex-col">
              <span className="text-[15px] font-bold">{t('nav.openCashier')}</span>
              <span className="truncate text-[12px] text-on-brand-surface-muted">{t('nav.openCashierHint')}</span>
            </span>
            <Icon name="chevronRight" size={16} className="ml-auto flex-none text-on-brand-surface-muted" />
          </NavLink>
          <div className="flex items-center gap-1 px-1 text-[12px]">
            <NavLink to="/legal/syarat" className="inline-flex min-h-8 items-center px-1 text-on-brand-surface-muted no-underline hover:text-white">
              {t('nav.terms')}
            </NavLink>
            <span className="text-on-brand-surface-muted" aria-hidden="true">
              ·
            </span>
            <NavLink to="/legal/privasi" className="inline-flex min-h-8 items-center px-1 text-on-brand-surface-muted no-underline hover:text-white">
              {t('nav.privacy')}
            </NavLink>
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar
          onOpenDrawer={() => setDrawerOpen(true)}
          setTitleSlot={setTitleSlot}
          setActionsSlot={setActionsSlot}
        />
        <AdminHeaderProvider value={headerSlots}>
          <main className="min-w-0 flex-1 p-3 md:p-3.5 lg:p-6">
            <Outlet />
          </main>
        </AdminHeaderProvider>
      </div>

      <PosDrawer open={drawerOpen} onClose={() => setDrawerOpen(false)} />
    </div>
  )
}
