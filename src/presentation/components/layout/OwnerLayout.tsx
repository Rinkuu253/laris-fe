import { NavLink, Outlet } from 'react-router-dom'
import { Logo } from '../brand/Logo'
import { Icon } from '../ui'
import { cn } from '@/core/lib/cn'
import { useSessionStore } from '../../stores/session-store'
import { useT } from '../../i18n/useT'
import { Topbar } from './Topbar'
import { ownerNav } from './owner-nav'


/**
 * Kerangka halaman pemilik: sidebar surface-brand (navigasi saja) + topbar (breadcrumb, bahasa, tema, akun).
 * Nav aktif memakai ungu core sebagai identitas. Desktop/tablet: sidebar tetap, hanya konten yang tergulir.
 */
export function OwnerLayout() {
  const tenant = useSessionStore((s) => s.auth?.tenant)
  const t = useT()
  return (
    <div className="flex min-h-dvh flex-col bg-page md:flex-row">
      <aside className="flex flex-col gap-5 bg-brand-surface px-4 py-5 text-on-brand-surface md:sticky md:top-0 md:h-dvh md:w-64 md:flex-none md:overflow-y-auto md:overscroll-contain">
        <div className="flex flex-col gap-1 px-1">
          <Logo tone="dark" size={30} />
          <span className="truncate text-sm text-on-brand-surface-muted">{tenant?.name}</span>
        </div>

        <nav aria-label={t('nav.section.manage')} className="flex flex-col gap-1">
          <span className="hidden px-3 pb-1 text-[11px] font-bold tracking-[0.08em] text-on-brand-surface-muted uppercase md:block">{t('nav.section.manage')}</span>
          <div className="flex flex-row flex-wrap gap-1 md:flex-col">
            {ownerNav.map((n) => (
              <NavLink
                key={n.to}
                to={n.to}
                end
                className={({ isActive }) =>
                  cn(
                    'flex h-11 items-center gap-3 rounded-control px-3 text-[15px] font-semibold no-underline',
                    isActive ? 'bg-core text-white' : 'text-on-brand-surface hover:bg-white/7 hover:text-white active:bg-white/7',
                  )
                }
              >
                <Icon name={n.icon} />
                {t(n.label)}
              </NavLink>
            ))}
          </div>
        </nav>

        {/* Bawah sidebar: satu kartu aksi ke kasir, lalu tautan legal kecil. Keluar/Kunci ada di menu akun (topbar). */}
        <div className="mt-auto flex flex-col gap-3">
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
        <Topbar />
        <main className="min-w-0 flex-1 p-5 md:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
