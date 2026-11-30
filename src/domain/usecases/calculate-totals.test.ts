import { describe, expect, it } from 'vitest'
import { calculateTotals, lineTotal } from './calculate-totals'
import type { OrderLine } from '../entities/order'

const line = (unitPrice: number, qty: number, addons: number[] = []): OrderLine => ({
  id: String(Math.random()),
  menuItemId: 'm',
  isCustom: false,
  name: 'x',
  unitPrice,
  menuPrice: unitPrice,
  qty,
  note: null,
  addons: addons.map((price) => ({ addonId: null, name: 'a', price, isCustom: true })),
})

const rates = { serviceOn: true, servicePct: 5, taxOn: true, taxPct: 10, priceIncludesTax: false, roundTo100: true }

describe('calculateTotals', () => {
  it('cocok dengan contoh kontrak API backend', () => {
    // subtotal 76000, service 3800, PB1 7980, sebelum bulat 87780, total 87800, rounding 20
    const t = calculateTotals([line(38000, 2)], rates)
    expect(t).toEqual({ subtotal: 76000, serviceCharge: 3800, tax: 7980, rounding: 20, total: 87800 })
  })

  it('menghitung add-on per qty', () => {
    expect(lineTotal(line(22000, 2, [5000]))).toBe(54000)
  })

  it('tanpa service, pajak, dan pembulatan', () => {
    const t = calculateTotals([line(10000, 3)], { ...rates, serviceOn: false, taxOn: false, roundTo100: false })
    expect(t).toEqual({ subtotal: 30000, serviceCharge: 0, tax: 0, rounding: 0, total: 30000 })
  })

  it('harga sudah termasuk pajak: pajak tidak ditambahkan', () => {
    const t = calculateTotals([line(110000, 1)], { ...rates, serviceOn: false, priceIncludesTax: true, roundTo100: false })
    expect(t.tax).toBe(10000)
    expect(t.total).toBe(110000)
  })

  it('pembulatan bisa negatif', () => {
    const t = calculateTotals([line(10040, 1)], { ...rates, serviceOn: false, taxOn: false })
    expect(t.total).toBe(10000)
    expect(t.rounding).toBe(-40)
  })
})

describe('pesanan ojol', () => {
  it('tanpa service charge, pajak tetap', () => {
    const t = calculateTotals([line(38000, 2)], rates, 'online')
    expect(t.serviceCharge).toBe(0)
    expect(t.tax).toBe(7600)
    expect(t.total).toBe(83600)
  })
})
