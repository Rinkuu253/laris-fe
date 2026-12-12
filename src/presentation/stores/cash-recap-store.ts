import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { uuidv7 } from '@/core/lib/id'
import { toLocalIso } from '@/core/lib/date'

export interface CashEntry {
  id: string
  shiftId: string
  type: 'in' | 'out'
  note: string
  amount: number
  createdAt: string
}

interface CashRecapState {
  entries: CashEntry[]
  addEntry: (input: { shiftId: string; type: 'in' | 'out'; note: string; amount: number }) => void
  removeEntry: (id: string) => void
}

/** Catatan kas masuk/keluar operasional selama shift berjalan untuk halaman Rekap Kas. */
export const useCashRecapStore = create<CashRecapState>()(
  persist(
    (set) => ({
      entries: [],
      addEntry: (input) =>
        set((s) => ({
          entries: [{ ...input, id: uuidv7(), createdAt: toLocalIso() }, ...s.entries],
        })),
      removeEntry: (id) => set((s) => ({ entries: s.entries.filter((e) => e.id !== id) })),
    }),
    { name: 'laris.cashRecap', storage: createJSONStorage(() => localStorage) },
  ),
)
