import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import type { LineAddon, OrderLine, OrderType } from '@/domain/entities/order'
import type { MenuItem } from '@/domain/entities/menu'
import * as cart from '@/domain/usecases/cart'
import { toLocalIso } from '@/core/lib/date'
import { indexedDbStorage } from '@/data/db/kv-storage'

interface CartState {
  lines: OrderLine[]
  orderType: OrderType
  table: string | null
  startedAt: string | null
  addMenuItem: (item: MenuItem) => void
  addCustomItem: (input: { name: string; price: number; qty: number }) => void
  changeQty: (lineId: string, delta: number) => void
  setUnitPrice: (lineId: string, price: number) => void
  addAddon: (lineId: string, addon: LineAddon) => void
  removeAddon: (lineId: string, index: number) => void
  setOrderType: (t: OrderType) => void
  setTable: (t: string | null) => void
  clear: () => void
}

const touch = (s: CartState) => s.startedAt ?? toLocalIso()

/** Keranjang aktif. Disimpan ke IndexedDB setiap berubah. Logikanya ada di domain/usecases/cart. */
export const useCartStore = create<CartState>()(
  persist(
    (set) => ({
      lines: [],
      orderType: 'dine_in',
      table: null,
      startedAt: null,
      addMenuItem: (item) => set((s) => ({ lines: cart.addMenuItem(s.lines, item), startedAt: touch(s) })),
      addCustomItem: (input) => set((s) => ({ lines: cart.addCustomItem(s.lines, input), startedAt: touch(s) })),
      changeQty: (id, d) => set((s) => ({ lines: cart.changeQty(s.lines, id, d) })),
      setUnitPrice: (id, p) => set((s) => ({ lines: cart.setUnitPrice(s.lines, id, p) })),
      addAddon: (id, a) => set((s) => ({ lines: cart.addAddon(s.lines, id, a) })),
      removeAddon: (id, i) => set((s) => ({ lines: cart.removeAddon(s.lines, id, i) })),
      setOrderType: (orderType) => set({ orderType }),
      setTable: (table) => set({ table }),
      clear: () => set({ lines: [], table: null, startedAt: null, orderType: 'dine_in' }),
    }),
    { name: 'laris.cart', storage: createJSONStorage(() => indexedDbStorage) },
  ),
)
