import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Icon, type IconName } from '../ui'
import { cn } from '@/core/lib/cn'
import { useSessionStore } from '../../stores/session-store'
import { useCashierStore } from '../../stores/cashier-store'
import { usePrefsStore, type Lang, type ThemePref } from '../../stores/prefs-store'
import { useT } from '../../i18n/useT'
import { ownerNav } from './owner-nav'

const themes: Array<{ value: ThemePref; icon: IconName; label: 'top.theme.light' | 'top.theme.dark' | 'top.theme.system' }> = [
  { value: 'light', icon: 'sun', label: 'top.theme.light' },
  { value: 'dark', icon: 'moon', label: 'top.theme.dark' },
  { value: 'system', icon: 'monitor', label: 'top.theme.system' },
]

/**
 * Header area kelola:
 * - Tablet (< lg): 1 header tunggal persis mockup (☰ + Judul & subjudul halaman + slot aksi halaman + < Kasir),
 *   tanpa breadcrumb PC / ID|EN / tema / dropdown akun agar layar lega & tidak double header.
 * - PC (lg+): Topbar penuh dengan breadcrumb, ID|EN, tema, dan menu akun.
 */
export function Topbar({
  onOpenDrawer,
  setTitleSlot,
  setActionsSlot,
}: {
  onOpenDrawer?: () => void
  setTitleSlot?: (el: HTMLDivElement | null) => void
  setActionsSlot?: (el: HTMLDivElement | null) => void
}) {
  const t = useT()
  const loc = useLocation()
  const tenant = useSessionStore((s) => s.auth?.tenant.name)
  const role = useCashierStore((s) => s.cashier?.role)
  const current = ownerNav.find((n) => n.to === loc.pathname.replace(/\/$/, ''))
  const canSummary = role === 'pemilik' || role === 'supervisor'
  return (
    <>
      {/* Header tunggal khusus Tablet / Mobile (< lg) */}
      <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-2.5 border-b border-line bg-card px-3.5 md:px-4 lg:hidden">
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          {onOpenDrawer && (
            <button
              type="button"
              aria-label="Buka menu navigasi"
              onClick={onOpenDrawer}
              className="flex size-10 flex-none cursor-pointer items-center justify-center rounded-control border-0 bg-transparent text-ink hover:bg-sunken active:bg-sunken"
            >
              <Icon name="menu" size={20} />
            </button>
          )}
          <div ref={setTitleSlot} className="min-w-0 flex-1" />
        </div>
        <div className="flex flex-none items-center gap-2">
          <div ref={setActionsSlot} className="flex flex-none items-center gap-1.5" />
          <Link
            to="/kasir"
            className="inline-flex h-9 flex-none items-center gap-1.5 rounded-control border border-line bg-card px-3 text-xs font-bold text-ink no-underline hover:bg-page active:bg-sunken"
          >
            <Icon name="back" size={15} /> {t('role.kasir')}
          </Link>
        </div>
      </header>

      {/* Topbar penuh khusus PC (lg+) */}
      <header className="sticky top-0 z-20 hidden h-16 items-center justify-between gap-3 border-b border-line bg-card px-8 lg:flex">
        <div className="flex min-w-0 items-center gap-2.5">
          <nav aria-label="Breadcrumb" className="min-w-0">
            <ol className="m-0 flex min-w-0 list-none items-center gap-1.5 p-0 text-sm">
              <li className="truncate text-ink-muted">{tenant}</li>
              <li className="text-ink-muted" aria-hidden="true">
                <Icon name="chevronRight" size={14} />
              </li>
              <li className={cn('truncate', current && current.to !== '/admin' ? 'text-ink-muted' : 'font-bold text-ink')}>
                {current && current.to !== '/admin' && canSummary ? (
                  <Link to="/admin" className="text-ink-muted no-underline hover:text-ink">
                    {t('crumb.admin')}
                  </Link>
                ) : (
                  t('crumb.admin')
                )}
              </li>
              {current && current.to !== '/admin' && (
                <>
                  <li className="text-ink-muted" aria-hidden="true">
                    <Icon name="chevronRight" size={14} />
                  </li>
                  <li className="truncate font-bold text-ink" aria-current="page">
                    {t(current.label)}
                  </li>
                </>
              )}
            </ol>
          </nav>
        </div>
        <div className="flex flex-none items-center gap-2">
          <LangSwitch />
          <ThemeMenu />
          <AccountMenu />
        </div>
      </header>
    </>
  )
}

function LangSwitch() {
  const t = useT()
  const { lang, setLang } = usePrefsStore()
  const opts: Lang[] = ['id', 'en']
  return (
    <div role="radiogroup" aria-label={t('top.language')} className="hidden h-8 items-center gap-0.5 rounded-control bg-sunken p-0.5 sm:flex lg:h-10 lg:p-1">
      {opts.map((l) => (
        <button
          key={l}
          type="button"
          role="radio"
          aria-checked={lang === l}
          onClick={() => setLang(l)}
          className={cn(
            'h-7 min-w-8 cursor-pointer rounded-[7px] border-0 px-1.5 text-[12px] font-bold uppercase lg:h-8 lg:min-w-10 lg:rounded-[8px] lg:px-2 lg:text-[13px]',
            lang === l ? 'bg-card text-ink shadow-[0_1px_2px_rgba(23,20,43,0.12)]' : 'bg-transparent text-ink-muted hover:text-ink',
          )}
        >
          {l}
        </button>
      ))}
    </div>
  )
}

/** Menu tarik-turun sederhana: tutup saat klik di luar atau Esc. */
function useDropdown() {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setOpen(false)
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])
  return { open, setOpen, ref }
}

const panel = 'absolute top-[calc(100%+8px)] right-0 z-30 flex min-w-[240px] flex-col gap-1 rounded-card border border-line bg-card p-2 shadow-[0_8px_24px_rgba(23,20,43,0.16)]'
const item = 'flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-control border-0 bg-transparent px-3 text-left text-[15px] font-semibold text-ink hover:bg-sunken active:bg-sunken'

function ThemeMenu() {
  const t = useT()
  const { theme, setTheme, lang, setLang } = usePrefsStore()
  const { open, setOpen, ref } = useDropdown()
  const now = themes.find((x) => x.value === theme) ?? themes[2]
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`${t('top.theme')}: ${t(now.label)}`}
        onClick={() => setOpen(!open)}
        className="flex size-8 cursor-pointer items-center justify-center rounded-control border border-line bg-card text-ink-soft hover:bg-sunken active:bg-sunken lg:size-10"
      >
        <Icon name={now.icon} size={17} />
      </button>
      {open && (
        <div role="menu" className={panel}>
          <span className="px-3 pt-1 pb-0.5 text-[12px] font-bold text-ink-muted">{t('top.theme')}</span>
          {themes.map((x) => (
            <button
              key={x.value}
              type="button"
              role="menuitemradio"
              aria-checked={theme === x.value}
              onClick={() => {
                setTheme(x.value)
                setOpen(false)
              }}
              className={item}
            >
              <Icon name={x.icon} />
              {t(x.label)}
              {theme === x.value && <Icon name="check" size={16} className="ml-auto text-brand" />}
            </button>
          ))}
          {/* Di layar sempit pilihan bahasa pindah ke sini. */}
          <div className="sm:hidden">
            <span className="block px-3 pt-2 pb-0.5 text-[12px] font-bold text-ink-muted">{t('top.language')}</span>
            {(['id', 'en'] as Lang[]).map((l) => (
              <button key={l} type="button" role="menuitemradio" aria-checked={lang === l} onClick={() => setLang(l)} className={item}>
                <Icon name="globe" />
                {l === 'id' ? 'Bahasa Indonesia' : 'English'}
                {lang === l && <Icon name="check" size={16} className="ml-auto text-brand" />}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

function AccountMenu() {
  const t = useT()
  const navigate = useNavigate()
  const auth = useSessionStore((s) => s.auth)
  const signOut = useSessionStore((s) => s.signOutOwner)
  const who = useCashierStore((s) => s.cashier)
  const lockCashier = useCashierStore((s) => s.lock)
  const { open, setOpen, ref } = useDropdown()
  const name = who?.name ?? auth?.owner.name ?? '-'
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={t('top.account')}
        onClick={() => setOpen(!open)}
        className="flex h-8 cursor-pointer items-center gap-1.5 rounded-control border border-line bg-card py-0 pr-2 pl-1 text-ink hover:bg-sunken active:bg-sunken lg:h-10 lg:gap-2"
      >
        <span className="flex size-6 items-center justify-center rounded-full bg-core-soft text-xs font-extrabold text-core lg:size-8 lg:text-sm">{name[0]}</span>
        <span className="hidden flex-col items-start leading-tight md:flex">
          <span className="text-[12px] font-bold lg:text-[13px]">{name}</span>
          {who && <span className="hidden text-[11px] text-ink-muted lg:block">{t(`role.${who.role}`)}</span>}
        </span>
        <Icon name="chevronDown" size={14} className="text-ink-muted" />
      </button>
      {open && (
        <div role="menu" className={cn(panel, 'min-w-[280px]')}>
          <div className="flex flex-col gap-0.5 px-3 py-2">
            <span className="text-[12px] font-bold text-ink-muted">{t('top.signedInAs')}</span>
            <span className="text-[15px] font-bold">
              {name} {who && <span className="font-semibold text-ink-muted">· {t(`role.${who.role}`)}</span>}
            </span>
            <span className="pt-1.5 text-[12px] font-bold text-ink-muted">{t('top.cafeAccount')}</span>
            <span className="text-sm">{auth?.tenant.name}</span>
            <span className="truncate text-[13px] text-ink-muted">{auth?.owner.email}</span>
          </div>
          <div className="my-1 h-px bg-line-soft" />
          <button
            type="button"
            role="menuitem"
            className={item}
            onClick={() => {
              // Kunci dilakukan di layar PIN; kalau dikunci di sini, guard /admin lebih dulu mengarahkan ke PIN pengaturan.
              navigate('/pin', { replace: true, state: { lock: true } })
            }}
          >
            <Icon name="lock" /> {t('top.lock')}
          </button>
          <button
            type="button"
            role="menuitem"
            className={cn(item, 'text-danger hover:bg-danger-soft active:bg-danger-soft')}
            onClick={() => {
              lockCashier()
              signOut()
              navigate('/masuk')
            }}
          >
            <Icon name="logout" />
            <span className="flex flex-col">
              {t('top.logout')}
              <span className="text-[12px] font-medium text-ink-muted">{t('top.logoutHint')}</span>
            </span>
          </button>
        </div>
      )}
    </div>
  )
}
