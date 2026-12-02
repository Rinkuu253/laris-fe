import type { OrderLine, OrderType, Totals } from '../entities/order'
import type { ReceiptSettings } from '../entities/receipt-settings'
import { discountAmount, type AppliedDiscount } from '../entities/discount'

export const addonsTotal = (line: Pick<OrderLine, 'addons'>): number =>
  line.addons.reduce((sum, a) => sum + a.price, 0)

/** (harga satuan + add-on) × qty, sebelum diskon. */
export const lineGross = (line: Pick<OrderLine, 'unitPrice' | 'qty' | 'addons'>): number =>
  (line.unitPrice + addonsTotal(line)) * line.qty

/** Potongan diskon baris dalam rupiah. */
export const lineDiscount = (line: Pick<OrderLine, 'unitPrice' | 'qty' | 'addons' | 'discount'>): number =>
  line.discount ? discountAmount(line.discount, lineGross(line)) : 0

/** (harga satuan + add-on) × qty − diskon baris. Sama dengan order_items.line_total di server. */
export const lineTotal = (line: Pick<OrderLine, 'unitPrice' | 'qty' | 'addons' | 'discount'>): number => lineGross(line) - lineDiscount(line)

export const isPriceChanged = (line: Pick<OrderLine, 'menuPrice' | 'unitPrice'>): boolean =>
  line.menuPrice !== null && line.menuPrice !== line.unitPrice

type Rates = Pick<ReceiptSettings, 'serviceOn' | 'servicePct' | 'taxOn' | 'taxPct' | 'priceIncludesTax' | 'roundTo100'>

/**
 * Rumus identik dengan backend (lairs-be src/shared/domain/pricing.ts, kontrak API "Rumus hitung"):
 * jumlah baris (setelah diskon item) → dikurangi diskon transaksi = subtotal → service dari subtotal →
 * pajak dari (subtotal + service) → pembulatan Math.round ke Rp100.
 * Bila harga sudah termasuk pajak, pajak adalah bagian di dalam harga dan tidak ditambahkan ke total.
 */
export function calculateTotals(lines: OrderLine[], rates: Rates, orderType: OrderType = 'dine_in', orderDiscount: AppliedDiscount | null = null): Totals {
  const itemsTotal = lines.reduce((s, l) => s + lineTotal(l), 0)
  const itemDiscount = lines.reduce((s, l) => s + lineDiscount(l), 0)
  const discount = orderDiscount ? discountAmount(orderDiscount, itemsTotal) : 0
  const subtotal = itemsTotal - discount
  // Pesanan ojol tidak dikenai service charge.
  const serviceCharge = rates.serviceOn && orderType !== 'online' ? Math.round((subtotal * rates.servicePct) / 100) : 0
  const base = subtotal + serviceCharge
  const tax = !rates.taxOn
    ? 0
    : rates.priceIncludesTax
      ? Math.round((base * rates.taxPct) / (100 + rates.taxPct))
      : Math.round((base * rates.taxPct) / 100)
  const raw = rates.taxOn && rates.priceIncludesTax ? base : base + tax
  const total = rates.roundTo100 ? Math.round(raw / 100) * 100 : raw
  return { subtotal, discount, itemDiscount, serviceCharge, tax, rounding: total - raw, total }
}
