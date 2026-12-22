import { Icon, type IconName } from '../ui'
import { cn } from '@/core/lib/cn'
import { usePrefsStore, type Lang, type ThemePref } from '../../stores/prefs-store'
import { useT } from '../../i18n/useT'
import { item, panel, useDropdown } from './dropdown'

const themes: Array<{ value: ThemePref; icon: IconName; label: 'top.theme.light' | 'top.theme.dark' | 'top.theme.system' }> = [
  { value: 'light', icon: 'sun', label: 'top.theme.light' },
  { value: 'dark', icon: 'moon', label: 'top.theme.dark' },
  { value: 'system', icon: 'monitor', label: 'top.theme.system' },
]

/** Pilihan tema (terang, gelap, ikut perangkat). Dipakai di header area kelola dan header kasir. */
export function ThemeMenu({ className }: { className?: string }) {
  const t = useT()
  const { theme, setTheme, lang, setLang } = usePrefsStore()
  const { open, setOpen, ref } = useDropdown()
  const now = themes.find((x) => x.value === theme) ?? themes[2]
  return (
    <div ref={ref} className="relative flex-none">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`${t('top.theme')}: ${t(now.label)}`}
        title={`${t('top.theme')}: ${t(now.label)}`}
        onClick={() => setOpen(!open)}
        className={cn(
          'flex cursor-pointer items-center justify-center rounded-control border border-line bg-card text-ink-soft hover:bg-sunken active:bg-sunken',
          className ?? 'size-8 lg:size-10',
        )}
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
