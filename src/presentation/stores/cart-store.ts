import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import type { Channel, LineAddon, OrderLine, OrderType } from '@/domain/entities/order'
import type { Bill } from '@/domain/entities/bill'
import type { BillContent } from '@/domain/usecases/bill'
import type { MenuItem } from '@/domain/entities/menu'
import type { AppliedDiscount } from '@/domain/entities/discount'
import type { OrderMember } from '@/domain/entities/member'
import * as cart from '@/domain/usecases/cart'
import { toLocalIso } from '@/core/lib/date'
import { indexedDbStorage } from '@/data/db/kv-storage'

interface CartState {
  lines: OrderLine[]
  orderType: OrderType
  channel: Channel | null
  table: string | null
  startedAt: string | null
  /** Diskon transaksi (seluruh pesanan). */
  orderDiscount: AppliedDiscount | null
  /** Member pelanggan (opsional). */
  member: OrderMember | null
  /** Pesanan tersimpan asal keranjang ini (bila dimuat dari Simpan pesanan); ikut ke order.paid. */
  savedOrderId: string | null
  /** Open bill yang sedang dibuka, seperti saat dimuat; dipakai untuk menghitung perubahannya. */
  bill: Bill | null
  loadBill: (bill: Bill) => void
  /** Ganti isi keranjang dengan hasil gabungan; `bill` null = bill sudah ditutup di perangkat lain. */
  applyBill: (content: BillContent, bill: Bill | null) => void
  /** Pasang/lepas member. Saat dilepas, diskon khusus member (id di `memberOnly`) ikut dilepas. */
  setMember: (m: OrderMember | null, memberOnly?: Set<string>) => void
  addMenuItem: (item: MenuItem) => void
  addConfiguredMenuItem: (input: {
    item: MenuItem
    qty: number
    unitPrice: number
    addons: LineAddon[]
    discount: AppliedDiscount | null
    note: string | null
  }) => void
  updateLine: (lineId: string, patch: { qty: number; unitPrice: number; addons: LineAddon[]; discount: AppliedDiscount | null; note: string | null }) => void
  removeLine: (lineId: string) => void
  setChannel: (c: Channel | null) => void
  addCustomItem: (input: { name: string; price: number; qty: number; note?: string | null }) => void
  loadDraft: (draft: {
    lines: OrderLine[]
    orderType: OrderType
    channel: Channel | null
    table: string | null
    orderDiscount: AppliedDiscount | null
    member: OrderMember | null
    savedOrderId?: string | null
  }) => void
  changeQty: (lineId: string, delta: number) => void
  setUnitPrice: (lineId: string, price: number) => void
  addAddon: (lineId: string, addon: LineAddon) => void
  removeAddon: (lineId: string, index: number) => void
  setLineDiscount: (lineId: string, d: AppliedDiscount | null) => void
  setOrderDiscount: (d: AppliedDiscount | null) => void
  setOrderType: (t: OrderType, menu: MenuItem[]) => void
  setTable: (t: string | null) => void
  clear: () => void
}

const touch = (s: CartState) => s.startedAt ?? toLocalIso()

const EMPTY = {
  lines: [],
  table: null,
  startedAt: null,
  orderType: 'dine_in' as const,
  channel: null,
  orderDiscount: null,
  member: null,
  savedOrderId: null,
  bill: null,
}
const contentOf = ({ lines, table, orderType, orderDiscount, member }: BillContent) => ({ lines, table, orderType, orderDiscount, member })

/** Keranjang aktif. Disimpan ke IndexedDB setiap berubah. Logikanya ada di domain/usecases/cart. */
export const useCartStore = create<CartState>()(
  persist(
    (set) => ({
      lines: [],
      orderType: 'dine_in',
      channel: null,
      table: null,
      startedAt: null,
      orderDiscount: null,
      member: null,
      savedOrderId: null,
      bill: null,
      loadBill: (bill) => set({ ...contentOf(bill), channel: null, savedOrderId: null, bill, startedAt: toLocalIso() }),
      applyBill: (content, bill) => set(bill || content.lines.length ? { ...contentOf(content), bill } : EMPTY),
      setMember: (member, memberOnly) =>
        set((s) => {
          if (member || !memberOnly?.size) return { member }
          const drop = (d: AppliedDiscount | null | undefined) => !!d?.discountId && memberOnly.has(d.discountId)
          return {
            member,
            orderDiscount: drop(s.orderDiscount) ? null : s.orderDiscount,
            lines: s.lines.map((l) => (drop(l.discount) ? { ...l, discount: null } : l)),
          }
        }),
      addMenuItem: (item) => set((s) => ({ lines: cart.addMenuItem(s.lines, item, s.orderType), startedAt: touch(s) })),
      addConfiguredMenuItem: (input) =>
        set((s) => ({
          lines: cart.addConfiguredMenuItem(s.lines, { ...input, orderType: s.orderType }),
          startedAt: touch(s),
        })),
      updateLine: (lineId, patch) => set((s) => ({ lines: cart.updateLine(s.lines, lineId, patch) })),
      removeLine: (lineId) => set((s) => ({ lines: cart.removeLine(s.lines, lineId) })),
      setChannel: (channel) => set({ channel }),
      addCustomItem: (input) => set((s) => ({ lines: cart.addCustomItem(s.lines, input), startedAt: touch(s) })),
      loadDraft: (draft) =>
        set({
          lines: draft.lines,
          orderType: draft.orderType,
          channel: draft.channel,
          table: draft.table,
          orderDiscount: draft.orderDiscount,
          member: draft.member,
          savedOrderId: draft.savedOrderId ?? null,
          bill: null,
          startedAt: toLocalIso(),
        }),
      changeQty: (id, d) => set((s) => ({ lines: cart.changeQty(s.lines, id, d) })),
      setUnitPrice: (id, p) => set((s) => ({ lines: cart.setUnitPrice(s.lines, id, p) })),
      addAddon: (id, a) => set((s) => ({ lines: cart.addAddon(s.lines, id, a) })),
      removeAddon: (id, i) => set((s) => ({ lines: cart.removeAddon(s.lines, id, i) })),
      setLineDiscount: (id, d) => set((s) => ({ lines: cart.setLineDiscount(s.lines, id, d) })),
      setOrderDiscount: (orderDiscount) => set({ orderDiscount }),
      setOrderType: (orderType, menu) =>
        set((s) => ({ orderType, channel: orderType === 'online' ? s.channel : null, table: orderType === 'dine_in' ? s.table : null, lines: cart.repriceForOrderType(s.lines, menu, orderType) })),
      setTable: (table) => set({ table }),
      clear: () => set(EMPTY),
    }),
    { name: 'laris.cart', storage: createJSONStorage(() => indexedDbStorage) },
  ),
)
