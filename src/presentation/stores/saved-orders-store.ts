import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import type { Channel, OrderLine, OrderType } from '@/domain/entities/order'
import type { AppliedDiscount } from '@/domain/entities/discount'
import type { OrderMember } from '@/domain/entities/member'
import type { PulledSavedOrder } from '@/domain/entities/sync'
import { indexedDbStorage } from '@/data/db/kv-storage'
import { uuidv7 } from '@/core/lib/id'
import { toLocalIso } from '@/core/lib/date'
import { enqueue } from './enqueue'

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

export const toSavedPayload = (o: SavedOrder, employeeId: string | null = null) => ({
  id: o.id,
  customerName: o.customerName.trim().slice(0, 60) || 'Pelanggan',
  savedAt: o.savedAt,
  orderType: o.orderType,
  channel: o.channel,
  table: o.table?.slice(0, 30) ?? null,
  lines: o.lines,
  orderDiscount: o.orderDiscount,
  member: o.member,
  employeeId,
})

interface SavedOrdersState {
  orders: SavedOrder[]
  save: (input: Omit<SavedOrder, 'id' | 'savedAt'>, employeeId?: string | null) => SavedOrder
  /** `loaded` = dibuka lagi ke keranjang; `deleted` = dibuang. */
  remove: (id: string, reason: 'loaded' | 'deleted') => void
  /** Gabungkan dengan hasil tarik. Perubahan perangkat ini yang belum terkirim tidak ditimpa. */
  merge: (pulled: PulledSavedOrder[], opts: { full: boolean; unsentSaved: Set<string>; unsentClosed: Set<string> }) => void
  clear: () => void
}

/** Pesanan tersimpan (keranjang ditahan, tetap bayar di depan). Sama di semua perangkat lewat server. */
export const useSavedOrdersStore = create<SavedOrdersState>()(
  persist(
    (set) => ({
      orders: [],
      save: (input, employeeId = null) => {
        const entry: SavedOrder = { ...input, id: uuidv7(), savedAt: toLocalIso() }
        set((s) => ({ orders: [entry, ...s.orders] }))
        enqueue('saved_order.saved', entry.id, toSavedPayload(entry, employeeId))
        return entry
      },
      remove: (id, reason) => {
        set((s) => ({ orders: s.orders.filter((o) => o.id !== id) }))
        enqueue('saved_order.closed', id, { id, closedAt: toLocalIso(), reason })
      },
      merge: (pulled, { full, unsentSaved, unsentClosed }) =>
        set((s) => {
          // Tarikan penuh memuat semua yang masih terbuka: sisanya sudah ditutup di perangkat lain.
          const byId = new Map(s.orders.filter((o) => !full || unsentSaved.has(o.id)).map((o) => [o.id, o]))
          for (const { status, ...o } of pulled) {
            if (status === 'open' && !unsentClosed.has(o.id)) byId.set(o.id, o)
            else byId.delete(o.id)
          }
          return { orders: [...byId.values()].sort((a, b) => Date.parse(b.savedAt) - Date.parse(a.savedAt)) }
        }),
      clear: () => set({ orders: [] }),
    }),
    { name: 'laris.savedOrders', storage: createJSONStorage(() => indexedDbStorage) },
  ),
)
