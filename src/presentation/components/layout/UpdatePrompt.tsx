import { useEffect } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { Button } from '../ui'
import { useCartStore } from '../../stores/cart-store'

/** Versi baru hanya dipasang saat tidak ada keranjang aktif, agar kasir tidak terganggu. */
export function UpdatePrompt() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    offlineReady: [offlineReady, setOfflineReady],
    updateServiceWorker,
  } = useRegisterSW()
  const cartBusy = useCartStore((s) => s.lines.length > 0)

  // Info "siap offline" hilang sendiri agar tidak menutupi tombol Bayar.
  useEffect(() => {
    if (!offlineReady) return
    const t = setTimeout(() => setOfflineReady(false), 4000)
    return () => clearTimeout(t)
  }, [offlineReady, setOfflineReady])

  if (!needRefresh && !offlineReady) return null
  return (
    <div role="status" className="fixed bottom-4 left-4 z-50 flex max-w-[360px] flex-col gap-3 rounded-card border border-line bg-card p-4 shadow-[0_8px_24px_rgba(23,20,43,0.12)]">
      <span className="text-sm font-semibold">
        {needRefresh
          ? cartBusy
            ? 'Versi baru siap. Selesaikan pesanan ini dulu, lalu perbarui.'
            : 'Versi baru Laris siap dipasang.'
          : 'Laris siap dipakai tanpa internet.'}
      </span>
      <div className="flex gap-2">
        {needRefresh && (
          <Button size="sm" disabled={cartBusy} onClick={() => updateServiceWorker(true)}>
            Perbarui sekarang
          </Button>
        )}
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            setNeedRefresh(false)
            setOfflineReady(false)
          }}
        >
          Nanti
        </Button>
      </div>
    </div>
  )
}
