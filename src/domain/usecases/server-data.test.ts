import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '@/data/db/database'
import { OutboxLocalRepository } from '@/data/repositories/outbox-local'
import { ShiftLocalRepository } from '@/data/repositories/shift-local'
import { OrderLocalRepository } from '@/data/repositories/order-local'
import { orderDetailSchema, toPaidOrder } from '@/data/repositories/report-api'
import { newOutboxEntry } from './outbox'
import { closeShift, commitOpeningCash, openShift } from './shift'
import { payOrder, toPaidPayload } from './pay-order'
import { addCustomItem } from './cart'
import { calculateTotalsWithTaxes, lineDiscount } from './calculate-totals'
import { shouldUploadLegacy } from './tax-rules'
import { categoryRowsFromProducts } from './reports'
import { toTaxRuleSave, type TaxRule } from '../entities/tax'
import { defaultReceiptSettings } from '../entities/receipt-settings'

const rule = (name: string, pct: number, productIds: string[], extra: Partial<TaxRule> = {}): TaxRule => ({
  id: name,
  name,
  pct,
  nature: 'exclusive',
  active: true,
  productIds,
  ...extra,
})

describe('antrean', () => {
  beforeEach(async () => {
    await db.delete()
    await db.open()
  })

  it('entri baru tidak mendahului yang sedang menunggu retry', async () => {
    const repo = new OutboxLocalRepository()
    const first = { ...newOutboxEntry('shift.opened', 's', {}), nextAttemptAt: 10_000 }
    await repo.add(first)
    expect(await repo.due(1, 50)).toEqual([])
    const second = newOutboxEntry('cash.recorded', 'c', {})
    await repo.add(second)
    expect((await repo.due(1, 50)).map((e) => e.id)).toEqual([first.id, second.id])
  })

  it('modal awal dikirim sekali per perubahan, sebelum tutup shift', async () => {
    const repo = new ShiftLocalRepository()
    const shift = await openShift(repo, { employeeId: 'e1', deviceId: 'd1', openingCash: 100_000 })
    await commitOpeningCash(repo, shift.id)
    expect(await db.outbox.count()).toBe(1)

    await repo.updateOpeningCash(shift.id, 150_000)
    await commitOpeningCash(repo, shift.id)
    await commitOpeningCash(repo, shift.id)
    await closeShift(repo, { ...shift, openingCash: 200_000 }, { closingCash: 200_000, expectedCash: 200_000 })
    const entries = (await db.outbox.toArray()).sort((a, b) => a.id.localeCompare(b.id))
    expect(entries.map((e) => e.type)).toEqual(['shift.opened', 'shift.opening_cash_changed', 'shift.opening_cash_changed', 'shift.closed'])
    expect(entries[2].payload).toMatchObject({ shiftId: shift.id, openingCash: 200_000 })
  })
})

describe('pajak dari server', () => {
  const menu = ['m1', 'm2']
  const server = [rule('PB1 (Pajak Restoran)', 10, ['m1', 'm2', 'manual'], { appliesToAllItems: true }), rule('Service', 5, ['m1', 'm2', 'manual'], { appliesToAllItems: true })]

  it('aturan lama dinaikkan hanya bila berbeda dan server masih bawaan', () => {
    // Menu baru (m2) belum tercakup di aturan lama: tetap dianggap semua menu.
    expect(shouldUploadLegacy([rule('PB1 (Pajak Restoran)', 10, ['manual', 'm1']), rule('Service', 5, ['manual', 'm1'])], server, menu)).toBe(false)
    expect(shouldUploadLegacy([rule('PB1 (Pajak Restoran)', 11, ['manual', 'm1', 'm2'])], server, menu)).toBe(true)
    expect(shouldUploadLegacy([], server, menu)).toBe(true)
    expect(shouldUploadLegacy([], [rule('PB1 (Pajak Restoran)', 8, ['m1'])], menu)).toBe(false)
  })

  it('semua menu dipilih disimpan sebagai berlaku untuk semua menu', () => {
    const base = { name: 'Layanan', pct: 5, nature: 'exclusive' as const, active: true }
    expect(toTaxRuleSave({ ...base, productIds: ['m1', 'm2', 'manual'] }, menu)).toMatchObject({ appliesToAllItems: true, appliesToCustom: true, menuItemIds: [], isService: true })
    expect(toTaxRuleSave({ ...base, productIds: ['m2'] }, menu)).toMatchObject({ appliesToAllItems: false, appliesToCustom: false, menuItemIds: ['m2'] })
  })

  it('isService dari server dipakai, bukan tebakan nama, dan rincian ikut di order.paid', async () => {
    await db.delete()
    await db.open()
    const lines = addCustomItem([], { name: 'Teh', price: 20_000, qty: 1 })
    const rules = [rule('Biaya kemasan', 5, ['manual'], { isService: true })]
    expect(calculateTotalsWithTaxes(lines, false, 'dine_in', null, rules)).toMatchObject({ serviceCharge: 1_000, tax: 0 })
    const order = await payOrder(new OrderLocalRepository(), {
      lines, orderType: 'take_away', channel: null, table: null, reference: null, method: 'qris', received: 0,
      settings: { ...defaultReceiptSettings, roundTo100: false }, taxRules: rules,
      device: { id: 'd1', code: 'KSR1' }, shiftId: 's1', employee: { id: 'e1', name: 'Rina' }, startedAt: '2026-12-22T10:00:00+07:00',
    })
    expect(toPaidPayload(order).taxBreakdown).toEqual(order.taxBreakdown)
    expect(order.taxBreakdown).toHaveLength(1)
  })
})

describe('laporan dari server', () => {
  it('kategori dijumlah dari baris produk', () => {
    const row = { menuItemId: 'm', isManual: false, name: 'A', categoryId: 'c1', categoryName: 'Kopi', sold: 1, gross: 10, service: 1, tax: 2, sales: 13 }
    const out = categoryRowsFromProducts([row, { ...row, menuItemId: 'm2', sold: 2 }, { ...row, isManual: true, categoryId: null, categoryName: null }])
    expect(out.map((r) => [r.id, r.name, r.sold, r.sales])).toEqual([['manual', 'Transaksi Manual', 1, 13], ['c1', 'Kopi', 3, 26]])
  })

  it('detail order server bisa dicetak ulang dengan potongan yang sama', () => {
    const order = toPaidOrder(
      orderDetailSchema.parse({
        order: { id: 'o', number: 'KSR1-20261222-0001', deviceId: 'd', shiftId: null, employeeId: null, employeeName: null, orderType: 'dine_in', table: '2', subtotal: 9_000, discount: 1_000, discountName: 'Teman', serviceCharge: 0, tax: 0, rounding: 0, total: 9_000, createdAt: 'x', paidAt: '2026-12-22T03:00:00.000Z', status: 'paid' },
        items: [{ id: 'l', menuItemId: 'm', isCustom: false, name: 'Kopi', unitPrice: 12_000, menuPrice: 12_000, qty: 1, note: null, addons: [], discount: 2_000, discountName: 'Promo' }],
        payments: [{ id: 'p', method: 'cash', amount: 9_000, received: 10_000, change: 1_000, reference: null }],
      }),
    )
    expect(lineDiscount(order.lines[0])).toBe(2_000)
    expect(order).toMatchObject({ discount: 1_000, itemDiscount: 2_000, syncStatus: 'sent', orderDiscount: { name: 'Teman', value: 1_000 } })
  })
})
