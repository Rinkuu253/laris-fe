import type { OrderLine, OrderType, Totals } from '../entities/order'
import type { ReceiptSettings } from '../entities/receipt-settings'

export const addonsTotal = (line: Pick<OrderLine, 'addons'>): number =>
  line.addons.reduce((sum, a) => sum + a.price, 0)

/** (harga satuan + add-on) × qty */
export const lineTotal = (line: Pick<OrderLine, 'unitPrice' | 'qty' | 'addons'>): number =>
  (line.unitPrice + addonsTotal(line)) * line.qty

export const isPriceChanged = (line: Pick<OrderLine, 'menuPrice' | 'unitPrice'>): boolean =>
  line.menuPrice !== null && line.menuPrice !== line.unitPrice

type Rates = Pick<ReceiptSettings, 'serviceOn' | 'servicePct' | 'taxOn' | 'taxPct' | 'priceIncludesTax' | 'roundTo100'>

/**
 * Rumus identik dengan backend (lairs-be src/shared/domain/pricing.ts, kontrak API "Rumus hitung"):
 * subtotal → service dari subtotal → pajak dari (subtotal + service) → pembulatan Math.round ke Rp100.
 * Bila harga sudah termasuk pajak, pajak adalah bagian di dalam harga dan tidak ditambahkan ke total.
 */
export function calculateTotals(lines: OrderLine[], rates: Rates, orderType: OrderType = 'dine_in'): Totals {
  const subtotal = lines.reduce((s, l) => s + lineTotal(l), 0)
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
  return { subtotal, serviceCharge, tax, rounding: total - raw, total }
}
