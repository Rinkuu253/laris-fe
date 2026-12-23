import { describe, expect, it } from 'vitest'
import type { OrderLine } from '../entities/order'
import { addedItems, diffBill, isBillChanged, rebaseCart, splitAdditions, type BillContent } from './bill'

const line = (id: string, qty = 1, o: Partial<OrderLine> = {}): OrderLine => ({
  id, menuItemId: id, isCustom: false, name: id, unitPrice: 10000, menuPrice: 10000, qty, note: null, addons: [], ...o,
})
const content = (lines: OrderLine[], o: Partial<BillContent> = {}): BillContent => ({
  lines, table: '4', orderType: 'dine_in', orderDiscount: null, member: null, ...o,
})
const disc = { discountId: null, name: 'Promo', kind: 'amount' as const, value: 1000, maxAmount: null }

describe('open bill', () => {
  it('tambahan jumlah jadi baris baru, baris berdiskon tidak dipecah', () => {
    const base = [line('kopi', 2), line('roti', 1, { discount: disc })]
    const out = splitAdditions(base, [line('kopi', 5), line('roti', 3, { discount: disc })])
    expect(out.map((l) => [l.name, l.qty])).toEqual([['kopi', 2], ['roti', 3], ['kopi', 3]])
    expect(new Set(out.map((l) => l.id)).size).toBe(3)
  })

  it('hanya selisih yang dikirim, dan dapur hanya menerima item baru', () => {
    const base = [line('kopi', 2), line('roti'), line('teh', 3)]
    const now = [line('kopi', 2), line('teh', 1), line('air', 2)]
    const d = diffBill(base, now)
    expect(d.changed.map((l) => l.id)).toEqual(['teh', 'air'])
    expect(d.removedLineIds).toEqual(['roti'])
    expect(addedItems(base, [...now, line('roti', 2)]).map((l) => [l.id, l.qty])).toEqual([['air', 2], ['roti', 1]])
  })

  it('urutan baris dan kolom kosong dari server bukan perubahan', () => {
    const a = content([line('kopi'), line('roti')])
    const b = content([line('roti', 1, { discount: null }), line('kopi')])
    expect(isBillChanged(a, b)).toBe(false)
    expect(isBillChanged(a, content(a.lines, { table: '5' }))).toBe(true)
  })

  it('bill berubah di perangkat lain: perubahan kasir di sini dipertahankan', () => {
    const base = content([line('kopi', 1), line('roti', 1), line('teh', 1)])
    const cart = content([line('kopi', 3), line('roti', 1), line('teh', 1), line('baru', 1)], { table: '7' })
    const fresh = content([line('kopi', 1), line('roti', 2), line('lain', 1)], { orderDiscount: disc })
    const out = rebaseCart(base, cart, fresh)
    expect(out.lines.map((l) => [l.name, l.qty])).toEqual([['kopi', 3], ['roti', 2], ['baru', 1], ['lain', 1]])
    expect(out).toMatchObject({ table: '7', orderDiscount: disc })
  })

  it('bill sudah dibayar di tempat lain: hanya item yang belum tersimpan yang tersisa', () => {
    const base = content([line('kopi', 1), line('roti', 1)])
    const out = rebaseCart(base, content([line('kopi', 3), line('roti', 1), line('baru', 1)]), null)
    expect(out.lines.map((l) => [l.name, l.qty])).toEqual([['kopi', 2], ['baru', 1]])
    expect(out.lines[0].id).not.toBe('kopi')
    expect(rebaseCart(base, base, null).lines).toEqual([])
  })
})
