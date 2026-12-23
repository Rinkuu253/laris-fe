import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import type { Bill, PulledBill } from '@/domain/entities/bill'
import type { OrderLine } from '@/domain/entities/order'
import { diffBill, splitAdditions, type BillContent } from '@/domain/usecases/bill'
import { indexedDbStorage } from '@/data/db/kv-storage'
import { uuidv7 } from '@/core/lib/id'
import { toLocalIso } from '@/core/lib/date'
import { enqueue } from './enqueue'

const toSavedPayload = (b: Bill, base: OrderLine[], employeeId: string | null) => {
  const { changed, removedLineIds } = diffBill(base, b.lines)
  return {
    id: b.id,
    customerName: b.customerName,
    openedAt: b.openedAt,
    savedAt: toLocalIso(),
    orderType: b.orderType,
    table: b.table?.slice(0, 30) ?? null,
    lines: changed,
    removedLineIds,
    orderDiscount: b.orderDiscount,
    member: b.member,
    employeeId,
  }
}

interface BillsState {
  bills: Bill[]
  open: (input: BillContent & { customerName: string }, employeeId: string | null) => Bill
  /** `base` = isi bill saat dimuat ke keranjang; hanya selisihnya yang dikirim. */
  update: (base: Bill, content: BillContent, employeeId: string | null) => Bill
  cancel: (bill: Bill, reason: string, employeeId: string | null) => void
  /** Setelah order.paid tersimpan di antrean; server menutup bill dari order itu. */
  settle: (id: string) => void
  /** Bill yang punya perubahan belum terkirim (`unsent`) tidak ditimpa; versi gabungannya datang di tarikan berikutnya. */
  merge: (pulled: PulledBill[], opts: { full: boolean; unsent: Set<string> }) => void
  clear: () => void
}

/** Bill yang belum dibayar, sama di semua perangkat lewat server. Tetap ada walau open bill dimatikan. */
export const useBillsStore = create<BillsState>()(
  persist(
    (set, get) => ({
      bills: [],
      open: ({ customerName, ...content }, employeeId) => {
        const bill: Bill = { ...content, id: uuidv7(), customerName: customerName.trim().slice(0, 60) || 'Pelanggan', openedAt: toLocalIso() }
        set((s) => ({ bills: [bill, ...s.bills] }))
        enqueue('bill.saved', bill.id, toSavedPayload(bill, [], employeeId))
        return bill
      },
      update: (base, content, employeeId) => {
        const bill: Bill = { ...base, ...content, lines: splitAdditions(base.lines, content.lines) }
        set((s) => ({ bills: s.bills.map((b) => (b.id === bill.id ? bill : b)) }))
        enqueue('bill.saved', bill.id, toSavedPayload(bill, base.lines, employeeId))
        return bill
      },
      cancel: (bill, reason, employeeId) => {
        get().settle(bill.id)
        enqueue('bill.cancelled', bill.id, { id: bill.id, cancelledAt: toLocalIso(), lineIds: bill.lines.map((l) => l.id), reason, employeeId })
      },
      settle: (id) => set((s) => ({ bills: s.bills.filter((b) => b.id !== id) })),
      merge: (pulled, { full, unsent }) =>
        set((s) => {
          const byId = new Map(s.bills.filter((b) => !full || unsent.has(b.id)).map((b) => [b.id, b]))
          for (const { status, ...b } of pulled) {
            if (unsent.has(b.id)) continue
            if (status === 'open') byId.set(b.id, b)
            else byId.delete(b.id)
          }
          return { bills: [...byId.values()].sort((a, b) => Date.parse(b.openedAt) - Date.parse(a.openedAt)) }
        }),
      clear: () => set({ bills: [] }),
    }),
    { name: 'laris.bills', storage: createJSONStorage(() => indexedDbStorage) },
  ),
)
