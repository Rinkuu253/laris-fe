import { formatPlain } from '@/core/lib/money'
import { receiptDateTime } from '@/core/lib/date'
import type { PaidOrder } from '../entities/order'
import { channelLabel, orderTypeLabel, paymentMethodLabel } from '../entities/order'
import type { ReceiptSettings } from '../entities/receipt-settings'
import { contactLine, type OutletProfile } from '../entities/outlet-profile'
import { lineDiscount } from '../usecases/calculate-totals'
import type { ReceiptLine } from '../services/printer'
import { ReceiptBuilder } from './builder'
import { COLS_58 } from './layout'

export type OutletLines = Pick<OutletProfile, 'name' | 'address' | 'phone' | 'social' | 'npwp'>

/** Kepala struk: identitas outlet (dari Profil outlet) lalu teks header (dari pengaturan struk). */
export function receiptHeader(outlet: OutletLines, header: string, width = COLS_58): ReceiptLine[] {
  return headerInto(new ReceiptBuilder(width), outlet, header).build()
}

function headerInto(r: ReceiptBuilder, outlet: OutletLines, header: string): ReceiptBuilder {
  r.title(outlet.name)
  if (outlet.address) r.center(outlet.address)
  const contact = contactLine(outlet)
  if (contact) r.center(contact)
  if (outlet.npwp) r.center(`NPWP ${outlet.npwp}`)
  if (header) r.center(header)
  return r
}

/** Struk penjualan; dipakai untuk pratinjau layar dan semua jalur printer. */
export function buildReceipt(order: PaidOrder, s: ReceiptSettings, outlet: OutletLines, width = COLS_58): ReceiptLine[] {
  const r = headerInto(new ReceiptBuilder(width), outlet, s.header)
  r.divider()

  const paid = new Date(order.paidAt)
  r.pair('No', order.number)
  r.pair(receiptDateTime(paid), s.showCashier ? `Kasir: ${order.employeeName}` : '')
  if (s.showOrderType) r.pair(order.channel ? channelLabel[order.channel] : orderTypeLabel[order.orderType], order.table ? `Meja ${order.table}` : '')
  r.divider()

  for (const line of order.lines) {
    r.text(line.name)
    r.pair(`  ${line.qty} x ${formatPlain(line.unitPrice)}`, formatPlain(line.qty * line.unitPrice))
    if (s.showAddons) {
      for (const a of line.addons) r.pair(`  + ${a.name}`, formatPlain(a.price * line.qty))
    }
    const cut = lineDiscount(line)
    if (cut) r.pair(`  Diskon ${line.discount!.name}`, `-${formatPlain(cut)}`)
    if (line.note) r.text(`  * ${line.note}`)
  }
  if (!s.showAddons) {
    const addonSum = order.lines.reduce((sum, l) => sum + l.addons.reduce((x, a) => x + a.price, 0) * l.qty, 0)
    if (addonSum) r.pair('  Tambahan', formatPlain(addonSum))
  }
  r.divider()

  const orderCut = order.discount ?? 0
  const pointsCut = order.pointsDiscount ?? 0
  r.pair('Subtotal', formatPlain(order.subtotal + orderCut + pointsCut))
  if (orderCut) r.pair(`Diskon ${order.orderDiscount?.name ?? ''}`.trim(), `-${formatPlain(orderCut)}`)
  if (pointsCut) r.pair(`Tukar ${formatPlain(order.pointsRedeemed ?? 0)} poin`, `-${formatPlain(pointsCut)}`)
  if (order.taxBreakdown && order.taxBreakdown.length > 0) {
    for (const tb of order.taxBreakdown) {
      if (!tb.included && tb.amount > 0) r.pair(`${tb.name} ${tb.pct}%`, formatPlain(tb.amount))
    }
  } else {
    if (order.serviceCharge) r.pair(`Service ${s.servicePct}%`, formatPlain(order.serviceCharge))
    if (order.tax && !order.taxIncluded) r.pair(`${s.taxType} ${s.taxPct}%`, formatPlain(order.tax))
  }
  if (order.rounding) r.pair('Pembulatan', formatPlain(order.rounding))
  r.total('TOTAL', formatPlain(order.total))
  for (const p of order.payments) {
    r.pair(paymentMethodLabel[p.method], formatPlain(p.received ?? p.amount))
    if (p.method === 'cash' && p.change !== null) r.pair('Kembali', formatPlain(p.change))
    if (p.reference) r.pair('  Ref', p.reference)
  }
  if (order.member) {
    r.divider()
    r.pair('Member', order.member.name.slice(0, width - 8))
    if (order.pointsEarned) r.pair('Poin didapat', `+${formatPlain(order.pointsEarned)}`)
    if (order.memberPointsTotal !== undefined) r.pair('Total poin', formatPlain(order.memberPointsTotal))
  }
  const included = order.taxBreakdown?.filter((t) => t.included && t.amount > 0) ?? []
  if (included.length > 0) {
    for (const tb of included) r.center(`Termasuk ${tb.name} ${tb.pct}% ${formatPlain(tb.amount)}`)
  } else if (order.taxIncluded) {
    r.center(`Termasuk ${s.taxType} ${s.taxPct}% ${formatPlain(order.tax)}`)
  }
  if (s.footer) {
    r.divider()
    r.center(s.footer)
  }
  return r.feed(4).build()
}
