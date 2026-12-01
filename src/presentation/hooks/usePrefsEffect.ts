import { useEffect } from 'react'
import { usePrefsStore } from '../stores/prefs-store'

/** Pasang tema (data-theme) dan bahasa (lang) di <html>. Mode "system" ikut pengaturan perangkat. */
export function usePrefsEffect() {
  const theme = usePrefsStore((s) => s.theme)
  const lang = usePrefsStore((s) => s.lang)
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const apply = () => {
      const dark = theme === 'dark' || (theme === 'system' && mq.matches)
      document.documentElement.dataset.theme = dark ? 'dark' : 'light'
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0E0C18' : '#17142B')
    }
    apply()
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [theme])
  useEffect(() => {
    document.documentElement.lang = lang
  }, [lang])
}
