import { useEffect, useState } from 'react'
import { container } from '@/di/container'
import type { ReportRepository } from '@/domain/repositories'
import { useSyncStore } from '../../stores/sync-store'

/**
 * Ambil laporan lintas perangkat dari server, setelah antrean perangkat ini dikirim.
 * `data` null = pakai hitungan dari perangkat (mode lokal, masih memuat, atau server tidak terjangkau).
 */
export function useServerReport<T>(load: (reports: ReportRepository) => Promise<T>, key: string): { data: T | null; failed: boolean } {
  const [state, setState] = useState<{ key: string; data: T | null; failed: boolean }>({ key, data: null, failed: false })

  useEffect(() => {
    const reports = container().reports
    if (!reports) return
    let alive = true
    useSyncStore
      .getState()
      .syncNow()
      .then(() => load(reports))
      .then((data) => alive && setState({ key, data, failed: false }))
      .catch(() => alive && setState({ key, data: null, failed: true }))
    return () => {
      alive = false
    }
    // `load` dibuat ulang tiap render; `key` yang menentukan kapan diambil lagi.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  // Hasil rentang sebelumnya tidak ditampilkan untuk rentang yang baru.
  return state.key === key ? state : { data: null, failed: false }
}
