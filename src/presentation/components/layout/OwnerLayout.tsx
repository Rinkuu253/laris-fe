import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { Logo } from '../brand/Logo'
import { Icon, type IconName } from '../ui'
import { cn } from '@/core/lib/cn'
import { useSessionStore } from '../../stores/session-store'
import { useCashierStore } from '../../stores/cashier-store'

const nav: Array<{ to: string; label: string; icon: IconName }> = [
  { to: '/admin', label: 'Ringkasan', icon: 'chart' },
  { to: '/admin/menu', label: 'Menu', icon: 'menu' },
  { to: '/admin/karyawan', label: 'Karyawan dan PIN', icon: 'users' },
  { to: '/admin/struk', label: 'Struk dan printer', icon: 'receipt' },
]

/** Kerangka halaman pemilik: sidebar surface-brand, nav aktif memakai ungu core sebagai identitas. */
export function OwnerLayout() {
  const tenant = useSessionStore((s) => s.auth?.tenant)
  const signOut = useSessionStore((s) => s.signOutOwner)
  const navigate = useNavigate()
  const who = useCashierStore((s) => s.cashier)
  return (
    <div className="flex min-h-dvh flex-col bg-page md:flex-row">
      {/* Desktop/tablet: sidebar tetap setinggi layar, hanya konten yang tergulir. */}
      <aside className="flex flex-col gap-6 bg-brand-surface p-5 text-on-brand-surface md:sticky md:top-0 md:h-dvh md:w-64 md:flex-none md:overflow-y-auto md:overscroll-contain">
        <div className="flex flex-col gap-1">
          <Logo tone="dark" size={30} />
          <span className="text-sm text-on-brand-surface-muted">
            {tenant?.name}
            {who ? ` · ${who.name}` : ''}
          </span>
        </div>
        <nav aria-label="Menu pemilik" className="flex flex-row flex-wrap gap-1 md:flex-col">
          {nav.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              end
              className={({ isActive }) =>
                cn(
                  'flex h-11 items-center gap-3 rounded-control px-3 text-[15px] font-semibold no-underline',
                  isActive ? 'bg-core text-white' : 'text-on-brand-surface hover:bg-white/7 hover:text-white',
                )
              }
            >
              <Icon name={n.icon} />
              {n.label}
            </NavLink>
          ))}
        </nav>
        <div className="mt-auto flex flex-col gap-1 text-sm">
          <NavLink to="/kasir" className="flex h-10 items-center gap-3 rounded-control px-3 font-semibold text-on-brand-surface no-underline hover:bg-white/7 hover:text-white">
            <Icon name="cashier" /> Buka kasir
          </NavLink>
          <button
            type="button"
            onClick={() => {
              // Kunci dilakukan di layar PIN; kalau dikunci di sini, guard /admin lebih dulu mengarahkan ke PIN pengaturan.
              navigate('/pin', { replace: true, state: { lock: true } })
            }}
            className="flex h-10 cursor-pointer items-center gap-3 rounded-control border-0 bg-transparent px-3 text-left font-semibold text-on-brand-surface hover:bg-white/7 hover:text-white"
          >
            <Icon name="lock" /> Kunci
          </button>
          <NavLink to="/legal/syarat" className="px-3 py-1 text-on-brand-surface-muted hover:text-white">
            Syarat dan Ketentuan
          </NavLink>
          <NavLink to="/legal/privasi" className="px-3 py-1 text-on-brand-surface-muted hover:text-white">
            Kebijakan Privasi
          </NavLink>
          <button
            type="button"
            onClick={() => {
              signOut()
              navigate('/masuk')
            }}
            className="flex h-10 cursor-pointer items-center gap-3 rounded-control border-0 bg-transparent px-3 text-left font-semibold text-on-brand-surface-muted hover:bg-white/7 hover:text-white"
          >
            <Icon name="logout" /> Keluar
          </button>
        </div>
      </aside>
      <main className="min-w-0 flex-1 p-5 md:p-8">
        <Outlet />
      </main>
    </div>
  )
}
