import { useEffect, useRef, useState } from 'react'

/** Menu tarik-turun sederhana: tutup saat klik di luar atau Esc. */
export function useDropdown() {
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

export const panel = 'absolute top-[calc(100%+8px)] right-0 z-30 flex min-w-[240px] flex-col gap-1 rounded-card border border-line bg-card p-2 shadow-[0_8px_24px_rgba(23,20,43,0.16)]'
export const item = 'flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-control border-0 bg-transparent px-3 text-left text-[15px] font-semibold text-ink hover:bg-sunken active:bg-sunken'
