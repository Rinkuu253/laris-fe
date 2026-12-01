import { useEffect } from 'react'

/**
 * Mode sentuh untuk layar kasir (tablet/layar sentuh).
 * Memasang kelas `kasir-mode` di <html> (lihat index.css): tanpa cubit-zoom,
 * tanpa tarik-untuk-muat-ulang, tanpa seleksi teks dan menu tekan-lama.
 * Safari iOS mengabaikan touch-action untuk cubit, jadi gesture-nya ditahan di sini.
 * Dashboard pemilik tidak memakai mode ini.
 */
export function useKasirTouchMode() {
  useEffect(() => {
    const root = document.documentElement
    root.classList.add('kasir-mode')
    const stop = (e: Event) => e.preventDefault()
    const stopPinch = (e: TouchEvent) => {
      if (e.touches.length > 1) e.preventDefault()
    }
    // Ctrl + scroll di touchpad/keyboard juga memicu zoom.
    const stopCtrlWheel = (e: WheelEvent) => {
      if (e.ctrlKey) e.preventDefault()
    }
    const stopContextMenu = (e: MouseEvent) => {
      const t = e.target as HTMLElement | null
      if (!t?.closest('input, textarea, [contenteditable="true"], .selectable')) e.preventDefault()
    }
    document.addEventListener('gesturestart', stop)
    document.addEventListener('touchmove', stopPinch, { passive: false })
    document.addEventListener('wheel', stopCtrlWheel, { passive: false })
    document.addEventListener('contextmenu', stopContextMenu)
    return () => {
      root.classList.remove('kasir-mode')
      document.removeEventListener('gesturestart', stop)
      document.removeEventListener('touchmove', stopPinch)
      document.removeEventListener('wheel', stopCtrlWheel)
      document.removeEventListener('contextmenu', stopContextMenu)
    }
  }, [])
}
