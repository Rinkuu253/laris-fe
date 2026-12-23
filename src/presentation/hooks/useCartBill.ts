import { useEffect, useState } from 'react'
import { isBillChanged, rebaseCart } from '@/domain/usecases/bill'
import { useBillsStore } from '../stores/bills-store'
import { useCartStore } from '../stores/cart-store'
import { useSyncStore } from '../stores/sync-store'

/**
 * Jaga keranjang tetap sama dengan bill yang sedang dibuka bila bill itu berubah di perangkat lain.
 * Dipasang di layar kasir dan bayar supaya total yang ditagih selalu versi terbaru.
 */
export function useCartBill(onNotice?: (msg: string) => void) {
  const bills = useBillsStore((s) => s.bills)
  const bill = useCartStore((s) => s.bill)
  const [ready, setReady] = useState(() => useBillsStore.persist.hasHydrated())
  useEffect(() => useBillsStore.persist.onFinishHydration(() => setReady(true)), [])

  // Tarik versi terbaru saat bill dibuka dan sekali lagi di layar bayar (tarikan rutin hanya tiap 5 menit).
  const billId = bill?.id
  useEffect(() => {
    if (billId) void useSyncStore.getState().syncNow({ pull: true })
  }, [billId])

  useEffect(() => {
    if (!ready || !bill) return
    const fresh = bills.find((b) => b.id === bill.id) ?? null
    if (fresh && !isBillChanged(bill, fresh)) return
    const cart = useCartStore.getState()
    const content = { lines: cart.lines, table: cart.table, orderType: bill.orderType, orderDiscount: cart.orderDiscount, member: cart.member }
    cart.applyBill(rebaseCart(bill, content, fresh), fresh)
    onNotice?.(fresh ? `Bill "${bill.customerName}" diperbarui dari perangkat lain` : `Bill "${bill.customerName}" sudah dibayar atau dibatalkan di perangkat lain`)
    // onNotice sengaja tidak ikut: hanya perubahan bill yang memicu.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, bill, bills])
}
