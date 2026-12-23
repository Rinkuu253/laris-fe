import { describe, expect, it } from 'vitest'
import { calculateTotals, calculateTotalsWithTaxes, lineTotal } from './calculate-totals'
import type { OrderLine } from '../entities/order'
import type { TaxRule } from '../entities/tax'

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
    expect(t).toEqual({ subtotal: 76000, discount: 0, pointsDiscount: 0, itemDiscount: 0, serviceCharge: 3800, tax: 7980, rounding: 20, total: 87800 })
  })

  it('menghitung add-on per qty', () => {
    expect(lineTotal(line(22000, 2, [5000]))).toBe(54000)
  })

  it('tanpa service, pajak, dan pembulatan', () => {
    const t = calculateTotals([line(10000, 3)], { ...rates, serviceOn: false, taxOn: false, roundTo100: false })
    expect(t).toEqual({ subtotal: 30000, discount: 0, pointsDiscount: 0, itemDiscount: 0, serviceCharge: 0, tax: 0, rounding: 0, total: 30000 })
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

describe('diskon', () => {
  const pct = (value: number, maxAmount: number | null = null) => ({ discountId: 'd', name: 'Promo', kind: 'percent' as const, value, maxAmount })
  const amt = (value: number) => ({ discountId: null, name: 'Potong', kind: 'amount' as const, value, maxAmount: null })
  const plain = { ...rates, serviceOn: false, taxOn: false, roundTo100: false }

  it('diskon item mengurangi lineTotal, ikut qty bila persen', () => {
    const l = { ...line(25000, 2, [5000]), discount: pct(10) }
    expect(lineTotal(l)).toBe(54000)
    expect(lineTotal({ ...l, discount: amt(100000) })).toBe(0)
  })

  it('diskon transaksi dari jumlah setelah diskon item, service dan pajak dari subtotal bersih', () => {
    // 30.000 − 5.000 (item) + 20.000 = 45.000; member 10% = 4.500; subtotal 40.500
    const lines = [{ ...line(25000, 1, [5000]), discount: amt(5000) }, line(20000, 1)]
    const t = calculateTotals(lines, rates, 'dine_in', pct(10))
    expect(t).toMatchObject({ itemDiscount: 5000, discount: 4500, subtotal: 40500, serviceCharge: 2025, tax: 4253 })
    expect(t.total).toBe(46800)
  })

  it('persen dibatasi maxAmount', () => {
    expect(calculateTotals([line(500000, 1)], plain, 'dine_in', pct(10, 25000)).discount).toBe(25000)
  })

  it('potongan tidak melebihi jumlah pesanan', () => {
    const t = calculateTotals([line(10000, 1)], plain, 'dine_in', amt(50000))
    expect(t).toMatchObject({ discount: 10000, subtotal: 0, total: 0 })
  })
})

describe('calculateTotalsWithTaxes (1 pintu Produk -> Pajak)', () => {
  const rules: TaxRule[] = [
    { id: 't-svc', name: 'Service', pct: 5, nature: 'exclusive', active: true, productIds: ['m', 'manual'] },
    { id: 't-pb1', name: 'PB1', pct: 10, nature: 'exclusive', active: true, productIds: ['m'] },
  ]

  it('menghitung Service 5% dan PB1 10% secara paralel setelah diskon', () => {
    const t = calculateTotalsWithTaxes([line(100000, 1)], false, 'dine_in', null, rules)
    expect(t.serviceCharge).toBe(5000)
    expect(t.tax).toBe(10000)
    expect(t.total).toBe(115000)
    expect(t.taxBreakdown).toHaveLength(2)
  })

  it('hanya mengenakan pajak pada produk yang dicentang (termasuk Tagihan tambahan)', () => {
    const manualLine: OrderLine = { ...line(20000, 1), menuItemId: null, isCustom: true }
    const t = calculateTotalsWithTaxes([manualLine], false, 'take_away', null, rules)
    // Hanya Service 5% yang punya 'manual'; PB1 tidak punya 'manual'
    expect(t.serviceCharge).toBe(1000)
    expect(t.tax).toBe(0)
    expect(t.total).toBe(21000)
  })

  it('pesanan Ojek online otomatis bebas pajak dan service', () => {
    const t = calculateTotalsWithTaxes([line(100000, 1)], true, 'online', null, rules)
    expect(t.serviceCharge).toBe(0)
    expect(t.tax).toBe(0)
    expect(t.taxBreakdown).toHaveLength(0)
    expect(t.total).toBe(100000)
  })

  it('pembulatan Rp100 diterapkan di akhir setelah pajak', () => {
    const t = calculateTotalsWithTaxes([line(10333, 1)], true, 'dine_in', null, [rules[1]])
    // 10333 + 10% (1033) = 11366 -> bulat ke 11400
    expect(t.tax).toBe(1033)
    expect(t.total).toBe(11400)
    expect(t.rounding).toBe(34)
  })
})
