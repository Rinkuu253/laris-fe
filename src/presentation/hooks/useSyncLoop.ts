import { useEffect } from 'react'
import { useSyncStore } from '../stores/sync-store'
import { useSessionStore } from '../stores/session-store'

/**
 * Antrean dikirim saat event online, saat aplikasi dibuka, dan setiap 30 detik
 * selama ada entri pending. Menu ditarik saat dibuka dan setiap 5 menit.
 */
export function useSyncLoop() {
  const hasDevice = useSessionStore((s) => !!s.deviceToken)
  useEffect(() => {
    if (!hasDevice) return
    const { syncNow, setOnline, refreshCounts } = useSyncStore.getState()
    void syncNow({ pull: true })
    const onOnline = () => {
      setOnline(true)
      void syncNow({ pull: true })
    }
    const onOffline = () => setOnline(false)
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    const push = setInterval(() => {
      if (useSyncStore.getState().pending > 0) void syncNow()
      else void refreshCounts()
    }, 30_000)
    const pull = setInterval(() => void syncNow({ pull: true }), 5 * 60_000)
    return () => {
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
      clearInterval(push)
      clearInterval(pull)
    }
  }, [hasDevice])
}
