import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { uuidv7 } from '@/core/lib/id'
import { toLocalIso } from '@/core/lib/date'
import { enqueue } from './enqueue'

export interface CashEntry {
  id: string
  shiftId: string
  type: 'in' | 'out'
  note: string
  amount: number
  createdAt: string
  employeeId?: string | null
}

export const toCashPayload = (e: CashEntry) => ({
  id: e.id,
  shiftId: e.shiftId,
  employeeId: e.employeeId ?? null,
  type: e.type,
  amount: e.amount,
  note: e.note.slice(0, 120),
  createdAt: e.createdAt,
})

interface CashRecapState {
  entries: CashEntry[]
  addEntry: (input: Omit<CashEntry, 'id' | 'createdAt'>) => void
  removeEntry: (id: string) => void
}

/** Catatan kas masuk/keluar operasional selama shift berjalan untuk halaman Rekap Kas. */
export const useCashRecapStore = create<CashRecapState>()(
  persist(
    (set) => ({
      entries: [],
      addEntry: (input) => {
        const entry: CashEntry = { ...input, id: uuidv7(), createdAt: toLocalIso() }
        set((s) => ({ entries: [entry, ...s.entries] }))
        enqueue('cash.recorded', entry.id, toCashPayload(entry))
      },
      removeEntry: (id) => {
        set((s) => ({ entries: s.entries.filter((e) => e.id !== id) }))
        enqueue('cash.removed', id, { id, removedAt: toLocalIso() })
      },
    }),
    { name: 'laris.cashRecap', storage: createJSONStorage(() => localStorage) },
  ),
)
