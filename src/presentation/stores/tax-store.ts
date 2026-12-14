import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { MANUAL_TAX_PRODUCT_ID, type TaxRule, type TaxRuleInput } from '@/domain/entities/tax'
import { uuidv7 } from '@/core/lib/id'

interface TaxState {
  rules: TaxRule[]
  seeded: boolean
  ensureSeeded: (menuIds: string[]) => void
  addRule: (input: TaxRuleInput) => TaxRule
  updateRule: (id: string, patch: Partial<TaxRuleInput>) => void
  toggleRule: (id: string) => void
  deleteRule: (id: string) => void
}

/**
 * Pengaturan pajak & biaya layanan terpusat (1 pintu di Produk -> Pajak).
 * Semua perhitungan Kasir, Pembayaran, Pratinjau Struk, dan Laporan Pajak membaca store ini.
 */
export const useTaxStore = create<TaxState>()(
  persist(
    (set, get) => ({
      rules: [],
      seeded: false,
      ensureSeeded: (menuIds) => {
        if (get().seeded) return
        const allIds = [MANUAL_TAX_PRODUCT_ID, ...menuIds]
        set({
          seeded: true,
          rules: [
            {
              id: 'tax-pb1',
              name: 'PB1 (Pajak Restoran)',
              pct: 10,
              nature: 'exclusive',
              active: true,
              productIds: allIds,
            },
            {
              id: 'tax-service',
              name: 'Service',
              pct: 5,
              nature: 'exclusive',
              active: true,
              productIds: allIds,
            },
            {
              id: 'tax-ppn',
              name: 'PPN',
              pct: 11,
              nature: 'exclusive',
              active: false,
              productIds: [],
            },
          ],
        })
      },
      addRule: (input) => {
        const rule: TaxRule = { ...input, id: uuidv7() }
        set((s) => ({ seeded: true, rules: [...s.rules, rule] }))
        return rule
      },
      updateRule: (id, patch) =>
        set((s) => ({
          rules: s.rules.map((r) => (r.id === id ? { ...r, ...patch } : r)),
        })),
      toggleRule: (id) =>
        set((s) => ({
          rules: s.rules.map((r) => (r.id === id ? { ...r, active: !r.active } : r)),
        })),
      deleteRule: (id) =>
        set((s) => ({
          rules: s.rules.filter((r) => r.id !== id),
        })),
    }),
    { name: 'laris.taxes', storage: createJSONStorage(() => localStorage) },
  ),
)
