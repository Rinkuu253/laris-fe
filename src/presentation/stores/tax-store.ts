import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import type { TaxRule } from '@/domain/entities/tax'

interface TaxState {
  rules: TaxRule[]
  /** `server` = salinan dari server; `local` = data versi lama yang hanya ada di perangkat ini. */
  source: 'local' | 'server'
  /** Versi lama: aturan sudah pernah dibuat di perangkat ini. */
  seeded: boolean
  /** Aturan lama sedang dinaikkan ke server dan belum selesai. */
  uploading: boolean
  setServerRules: (rules: TaxRule[]) => void
  reset: () => void
}

/**
 * Salinan aturan pajak & biaya layanan dari server (diatur di Produk -> Pajak), supaya kasir bisa
 * menghitung saat offline. Semua perhitungan Kasir, Pembayaran, dan Pratinjau Struk membaca store ini.
 */
export const useTaxStore = create<TaxState>()(
  persist(
    (set) => ({
      rules: [],
      source: 'local',
      seeded: false,
      uploading: false,
      setServerRules: (rules) => set({ rules, source: 'server', seeded: true, uploading: false }),
      reset: () => set({ rules: [], source: 'local', seeded: false, uploading: false }),
    }),
    { name: 'laris.taxes', storage: createJSONStorage(() => localStorage) },
  ),
)
