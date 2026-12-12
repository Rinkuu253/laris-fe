import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import type { Channel, OrderLine, OrderType } from '@/domain/entities/order'
import type { AppliedDiscount } from '@/domain/entities/discount'
import type { OrderMember } from '@/domain/entities/member'
import { indexedDbStorage } from '@/data/db/kv-storage'
import { uuidv7 } from '@/core/lib/id'
import { toLocalIso } from '@/core/lib/date'

export interface SavedOrder {
  id: string
  customerName: string
  isMember: boolean
  savedAt: string
  lines: OrderLine[]
  orderType: OrderType
  channel: Channel | null
  table: string | null
  orderDiscount: AppliedDiscount | null
  member: OrderMember | null
}

interface SavedOrdersState {
  orders: SavedOrder[]
  save: (input: Omit<SavedOrder, 'id' | 'savedAt'>) => SavedOrder
  remove: (id: string) => void
  clear: () => void
}

/** Transaksi tersimpan (tahan/open bill) untuk dibayar di akhir. Disimpan di IndexedDB. */
export const useSavedOrdersStore = create<SavedOrdersState>()(
  persist(
    (set) => ({
      orders: [],
      save: (input) => {
        const entry: SavedOrder = { ...input, id: uuidv7(), savedAt: toLocalIso() }
        set((s) => ({ orders: [entry, ...s.orders] }))
        return entry
      },
      remove: (id) => set((s) => ({ orders: s.orders.filter((o) => o.id !== id) })),
      clear: () => set({ orders: [] }),
    }),
    { name: 'laris.savedOrders', storage: createJSONStorage(() => indexedDbStorage) },
  ),
)
