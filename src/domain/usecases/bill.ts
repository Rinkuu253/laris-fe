import { uuidv7 } from '@/core/lib/id'
import type { Bill } from '../entities/bill'
import type { OrderLine } from '../entities/order'

/** Isi keranjang yang ikut tersimpan di bill. */
export type BillContent = Pick<Bill, 'lines' | 'table' | 'orderType' | 'orderDiscount' | 'member'>

/** Urutan kunci bisa berbeda antara data lokal dan dari server; null dan tidak ada dianggap sama. */
const canonical = (v: unknown): unknown => {
  if (Array.isArray(v)) return v.map(canonical)
  if (v && typeof v === 'object') {
    return Object.fromEntries(
      Object.entries(v)
        .filter(([, x]) => x != null)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, x]) => [k, canonical(x)]),
    )
  }
  return v ?? null
}
const same = (a: unknown, b: unknown) => JSON.stringify(canonical(a)) === JSON.stringify(canonical(b))
const sorted = (lines: OrderLine[]) => [...lines].sort((a, b) => a.id.localeCompare(b.id))
const byId = (lines: OrderLine[]) => new Map(lines.map((l) => [l.id, l]))

/**
 * Tambahan jumlah pada baris lama dijadikan baris baru, supaya tambahan dari dua perangkat sama-sama
 * terhitung. Baris berdiskon tidak dipecah karena potongannya bisa berubah.
 */
export function splitAdditions(base: OrderLine[], lines: OrderLine[]): OrderLine[] {
  const old = byId(base)
  const extra: OrderLine[] = []
  const kept = lines.map((l) => {
    const before = old.get(l.id)
    if (!before || l.qty <= before.qty || l.discount) return l
    extra.push({ ...l, id: uuidv7(), qty: l.qty - before.qty })
    return { ...l, qty: before.qty }
  })
  return [...kept, ...extra]
}

/** Baris yang perlu dikirim: hanya yang baru atau berubah, dan yang dihapus. */
export function diffBill(base: OrderLine[], lines: OrderLine[]): { changed: OrderLine[]; removedLineIds: string[] } {
  const old = byId(base)
  const now = byId(lines)
  return {
    changed: lines.filter((l) => !same(l, old.get(l.id))),
    removedLineIds: base.filter((l) => !now.has(l.id)).map((l) => l.id),
  }
}

/** Item yang belum pernah dipesan ke dapur: baris baru dan tambahan jumlah. */
export function addedItems(base: OrderLine[], lines: OrderLine[]): OrderLine[] {
  const old = byId(base)
  return lines.flatMap((l) => {
    const qty = l.qty - (old.get(l.id)?.qty ?? 0)
    return qty > 0 ? [{ ...l, qty }] : []
  })
}

export const isBillChanged = (base: BillContent, cart: BillContent): boolean =>
  !same(sorted(base.lines), sorted(cart.lines)) ||
  !same(base.table, cart.table) ||
  !same(base.orderType, cart.orderType) ||
  !same(base.orderDiscount, cart.orderDiscount) ||
  !same(base.member, cart.member)

/**
 * Bill yang sedang dibuka di keranjang berubah di perangkat lain. Perubahan kasir di sini dipertahankan,
 * sisanya mengikuti versi terbaru. `fresh` null = bill sudah dibayar atau dibatalkan: yang tersisa
 * hanya item yang belum pernah tersimpan di bill.
 */
export function rebaseCart(base: BillContent, cart: BillContent, fresh: BillContent | null): BillContent {
  const old = byId(base.lines)
  const next = byId(fresh?.lines ?? [])
  const inCart = byId(cart.lines)
  const lines = cart.lines.flatMap((l) => {
    const before = old.get(l.id)
    if (!before) return [l]
    const latest = next.get(l.id)
    if (latest) return [same(l, before) ? latest : l]
    const extra = l.qty - before.qty
    return extra > 0 ? [{ ...l, id: uuidv7(), qty: extra }] : []
  })
  for (const l of next.values()) if (!old.has(l.id) && !inCart.has(l.id)) lines.push(l)
  if (!fresh) return { ...cart, lines }
  const pick = <K extends 'table' | 'orderType' | 'orderDiscount' | 'member'>(k: K): BillContent[K] => (same(cart[k], base[k]) ? fresh[k] : cart[k])
  return { lines, table: pick('table'), orderType: pick('orderType'), orderDiscount: pick('orderDiscount'), member: pick('member') }
}
