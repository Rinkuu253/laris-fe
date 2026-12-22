import { useEffect, useRef } from 'react'

interface NumpadHandlers {
  onDigit: (d: string) => void
  onBackspace: () => void
  /** Tombol Delete atau C. */
  onClear?: () => void
  /** Kembalikan true bila Enter dipakai, supaya tombol yang sedang fokus tidak ikut tertekan. */
  onEnter?: () => boolean
}

/**
 * Keyboard fisik dan numpad untuk keypad di layar. Diam saat kasir sedang mengetik
 * di kolom lain atau saat ada dialog terbuka, jadi angka tidak masuk dua kali.
 */
export function useNumpadKeys(handlers: NumpadHandlers, enabled = true) {
  const ref = useRef(handlers)
  useEffect(() => {
    ref.current = handlers
  })
  useEffect(() => {
    if (!enabled) return
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return
      if (e.target instanceof Element && e.target.closest('input, textarea, select, [contenteditable="true"]')) return
      if (document.querySelector('dialog[open], [role="dialog"]')) return
      const h = ref.current
      // Numpad dibaca dari kode tombolnya, jadi tetap jalan walau NumLock mati.
      const digit = /^\d$/.test(e.key) ? e.key : /^Numpad(\d)$/.exec(e.code)?.[1]
      if (digit) {
        e.preventDefault()
        h.onDigit(digit)
      } else if (e.key === 'Backspace') h.onBackspace()
      else if (e.code === 'Delete' || e.key.toLowerCase() === 'c') h.onClear?.()
      else if (e.key === 'Enter' && !e.repeat && h.onEnter?.()) e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [enabled])
}
