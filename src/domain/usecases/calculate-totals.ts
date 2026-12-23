import type { OrderLine, OrderType, Totals } from '../entities/order'
import type { ReceiptSettings } from '../entities/receipt-settings'
import { discountAmount, type AppliedDiscount } from '../entities/discount'
import { isServiceTaxName, MANUAL_TAX_PRODUCT_ID, type TaxLineBreakdown, type TaxRule } from '../entities/tax'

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
 * jumlah baris (setelah diskon item) → dikurangi diskon transaksi dan tukar poin = subtotal → service dari subtotal →
 * pajak dari (subtotal + service) → pembulatan Math.round ke Rp100.
 * Bila harga sudah termasuk pajak, pajak adalah bagian di dalam harga dan tidak ditambahkan ke total.
 */
export function calculateTotals(lines: OrderLine[], rates: Rates, orderType: OrderType = 'dine_in', orderDiscount: AppliedDiscount | null = null, pointsCut = 0): Totals {
  const itemsTotal = lines.reduce((s, l) => s + lineTotal(l), 0)
  const itemDiscount = lines.reduce((s, l) => s + lineDiscount(l), 0)
  const discount = orderDiscount ? discountAmount(orderDiscount, itemsTotal) : 0
  const pointsDiscount = Math.min(Math.max(0, pointsCut), itemsTotal - discount)
  const subtotal = itemsTotal - discount - pointsDiscount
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
  return { subtotal, discount, pointsDiscount, itemDiscount, serviceCharge, tax, rounding: total - raw, total }
}

/**
 * Perhitungan pajak terpadu 1 pintu (dari Produk -> Pajak):
 * - Semua pajak & biaya layanan aktif dihitung PARALEL dari harga produk kena pajak setelah diskon.
 * - Pesanan Ojek online ('online') otomatis bebas pajak & service charge.
 * - Pembulatan ke kelipatan Rp100 diterapkan di akhir setelah pajak.
 */
export function calculateTotalsWithTaxes(
  lines: OrderLine[],
  roundTo100: boolean,
  orderType: OrderType = 'dine_in',
  orderDiscount: AppliedDiscount | null = null,
  taxRules: TaxRule[] = [],
  /** Potongan rupiah dari poin member yang ditukar. */
  pointsCut = 0,
): Totals & { taxBreakdown: TaxLineBreakdown[]; taxIncluded: boolean } {
  const itemsTotal = lines.reduce((s, l) => s + lineTotal(l), 0)
  const itemDiscount = lines.reduce((s, l) => s + lineDiscount(l), 0)
  const discount = orderDiscount ? discountAmount(orderDiscount, itemsTotal) : 0
  const pointsDiscount = Math.min(Math.max(0, pointsCut), itemsTotal - discount)
  const subtotal = itemsTotal - discount - pointsDiscount
  const discRatio = itemsTotal > 0 ? subtotal / itemsTotal : 1

  const taxBreakdown: TaxLineBreakdown[] = []
  let serviceCharge = 0
  let taxExclusive = 0
  let taxInclusive = 0

  if (orderType !== 'online' && subtotal > 0) {
    for (const rule of taxRules) {
      if (!rule.active || rule.pct <= 0) continue
      const eligibleIds = new Set(rule.productIds)
      const eligibleGross = lines.reduce((sum, l) => {
        const key = l.isCustom || !l.menuItemId ? MANUAL_TAX_PRODUCT_ID : l.menuItemId
        return eligibleIds.has(key) ? sum + lineTotal(l) : sum
      }, 0)
      if (eligibleGross <= 0) continue

      const eligibleNet = eligibleGross * discRatio
      const included = rule.nature === 'inclusive'
      const amount = included
        ? Math.round((eligibleNet * rule.pct) / (100 + rule.pct))
        : Math.round((eligibleNet * rule.pct) / 100)
      const isService = rule.isService ?? isServiceTaxName(rule.name)

      taxBreakdown.push({
        taxId: rule.id,
        name: rule.name,
        pct: rule.pct,
        amount,
        included,
        isService,
      })

      if (!included) {
        if (isService) serviceCharge += amount
        else taxExclusive += amount
      } else {
        taxInclusive += amount
      }
    }
  }

  const raw = subtotal + serviceCharge + taxExclusive
  const total = roundTo100 && raw > 0 ? Math.round(raw / 100) * 100 : raw
  const tax = taxExclusive > 0 ? taxExclusive : taxInclusive
  const taxIncluded = taxExclusive === 0 && taxInclusive > 0

  return {
    subtotal,
    discount,
    pointsDiscount,
    itemDiscount,
    serviceCharge,
    tax,
    rounding: total - raw,
    total,
    taxBreakdown,
    taxIncluded,
  }
}
