import { formatPlain } from '@/core/lib/money'
import { receiptDateTime } from '@/core/lib/date'
import type { PaidOrder } from '../entities/order'
import { channelLabel, orderTypeLabel, paymentMethodLabel } from '../entities/order'
import type { ReceiptSettings } from '../entities/receipt-settings'
import type { ReceiptLine } from '../services/printer'
import { contactLine, type OutletProfile } from '../entities/outlet-profile'
import { lineDiscount } from './calculate-totals'

/** Satu baris struk 58mm muat 32 karakter (80mm: 48). */
export const COLS_58 = 32

/** Potong teks panjang ke beberapa baris tanpa memotong kata bila bisa. */
export function wrapText(text: string, width: number): string[] {
  const out: string[] = []
  for (const para of text.split('\n')) {
    let line = ''
    for (const word of para.split(/\s+/).filter(Boolean)) {
      if (word.length > width) {
        if (line) out.push(line)
        for (let i = 0; i < word.length; i += width) out.push(word.slice(i, i + width))
        line = out.pop() ?? ''
        if (line.length === width) {
          out.push(line)
          line = ''
        }
        continue
      }
      const next = line ? `${line} ${word}` : word
      if (next.length > width) {
        out.push(line)
        line = word
      } else line = next
    }
    out.push(line)
  }
  return out
}

/** Kiri dan kanan dalam satu baris; kiri dipotong bila tidak muat. */
export function pairLine(left: string, right: string, width: number): string {
  const space = width - right.length - 1
  const l = left.length > space ? left.slice(0, Math.max(0, space)) : left
  return l + ' '.repeat(Math.max(1, width - l.length - right.length)) + right
}

type OutletLines = Pick<OutletProfile, 'name' | 'address' | 'phone' | 'social' | 'npwp'>

/** Kepala struk: identitas outlet (dari Profil outlet) lalu teks header (dari pengaturan struk). */
export function receiptHeader(outlet: OutletLines, header: string, width = COLS_58): ReceiptLine[] {
  const L: ReceiptLine[] = []
  const center = (t: string, opts?: { bold?: boolean; big?: boolean; tall?: boolean }) => {
    const maxW = opts?.big ? Math.floor(width / 2) : width
    wrapText(t, maxW).forEach((x) =>
      L.push({ kind: 'text', text: x, align: 'center', bold: opts?.bold, big: opts?.big, tall: opts?.tall }),
    )
  }
  const title = outlet.name.trim().toUpperCase()
  // Nama <= 16 huruf pakai 2x lebar+tinggi; nama > 16 huruf pakai 2x tinggi (tetap 32 kolom) agar tidak terpotong!
  if (title.length <= Math.floor(width / 2)) {
    center(title, { bold: true, big: true })
  } else {
    center(title, { bold: true, tall: true })
  }
  if (outlet.address) center(outlet.address)
  const contact = contactLine(outlet)
  if (contact) center(contact)
  if (outlet.npwp) center(`NPWP ${outlet.npwp}`)
  if (header) center(header)
  return L
}

/** Menyusun struk sebagai daftar baris; dipakai untuk pratinjau layar dan printer ESC/POS. */
export function buildReceipt(order: PaidOrder, s: ReceiptSettings, outlet: OutletLines, width = COLS_58): ReceiptLine[] {
  const L: ReceiptLine[] = receiptHeader(outlet, s.header, width)
  const center = (t: string, bold = false, big = false) =>
    wrapText(t, width).forEach((x) => L.push({ kind: 'text', text: x, align: 'center', bold, big }))
  L.push({ kind: 'divider' })

  const paid = new Date(order.paidAt)
  L.push({ kind: 'pair', left: 'No', right: order.number })
  L.push({ kind: 'pair', left: receiptDateTime(paid), right: s.showCashier ? `Kasir: ${order.employeeName}` : '' })
  if (s.showOrderType) L.push({ kind: 'pair', left: order.channel ? channelLabel[order.channel] : orderTypeLabel[order.orderType], right: order.table ? `Meja ${order.table}` : '' })
  L.push({ kind: 'divider' })

  for (const line of order.lines) {
    wrapText(line.name, width).forEach((t) => L.push({ kind: 'text', text: t }))
    L.push({ kind: 'pair', left: `  ${line.qty} x ${formatPlain(line.unitPrice)}`, right: formatPlain(line.qty * line.unitPrice) })
    if (s.showAddons) {
      for (const a of line.addons) L.push({ kind: 'pair', left: `  + ${a.name}`, right: formatPlain(a.price * line.qty) })
    }
    const cut = lineDiscount(line)
    if (cut) L.push({ kind: 'pair', left: `  Diskon ${line.discount!.name}`, right: `-${formatPlain(cut)}` })
    if (line.note) wrapText(`  * ${line.note}`, width).forEach((t) => L.push({ kind: 'text', text: t }))
  }
  if (!s.showAddons) {
    const addonSum = order.lines.reduce((sum, l) => sum + l.addons.reduce((x, a) => x + a.price, 0) * l.qty, 0)
    if (addonSum) L.push({ kind: 'pair', left: '  Tambahan', right: formatPlain(addonSum) })
  }
  L.push({ kind: 'divider' })

  const orderCut = order.discount ?? 0
  L.push({ kind: 'pair', left: 'Subtotal', right: formatPlain(order.subtotal + orderCut) })
  if (orderCut) L.push({ kind: 'pair', left: `Diskon ${order.orderDiscount?.name ?? ''}`.trim(), right: `-${formatPlain(orderCut)}` })
  if (order.taxBreakdown && order.taxBreakdown.length > 0) {
    for (const tb of order.taxBreakdown) {
      if (!tb.included && tb.amount > 0) {
        L.push({ kind: 'pair', left: `${tb.name} ${tb.pct}%`, right: formatPlain(tb.amount) })
      }
    }
  } else {
    if (order.serviceCharge) L.push({ kind: 'pair', left: `Service ${s.servicePct}%`, right: formatPlain(order.serviceCharge) })
    if (order.tax && !order.taxIncluded) L.push({ kind: 'pair', left: `${s.taxType} ${s.taxPct}%`, right: formatPlain(order.tax) })
  }
  if (order.rounding) L.push({ kind: 'pair', left: 'Pembulatan', right: formatPlain(order.rounding) })
  L.push({ kind: 'divider' })
  L.push({ kind: 'pair', left: 'TOTAL', right: formatPlain(order.total), bold: true, tall: true })
  L.push({ kind: 'divider' })
  for (const p of order.payments) {
    L.push({ kind: 'pair', left: paymentMethodLabel[p.method], right: formatPlain(p.received ?? p.amount) })
    if (p.method === 'cash' && p.change !== null) L.push({ kind: 'pair', left: 'Kembali', right: formatPlain(p.change) })
    if (p.reference) L.push({ kind: 'pair', left: '  Ref', right: p.reference })
  }
  if (order.member) {
    L.push({ kind: 'divider' })
    L.push({ kind: 'pair', left: 'Member', right: order.member.name.slice(0, width - 8) })
    if (order.pointsEarned) L.push({ kind: 'pair', left: 'Poin didapat', right: `+${order.pointsEarned}` })
    if (order.memberPointsTotal !== undefined) L.push({ kind: 'pair', left: 'Total poin', right: String(order.memberPointsTotal) })
  }
  if (order.taxBreakdown && order.taxBreakdown.some((t) => t.included && t.amount > 0)) {
    for (const tb of order.taxBreakdown.filter((t) => t.included && t.amount > 0)) {
      center(`Termasuk ${tb.name} ${tb.pct}% ${formatPlain(tb.amount)}`)
    }
  } else if (order.taxIncluded) {
    center(`Termasuk ${s.taxType} ${s.taxPct}% ${formatPlain(order.tax)}`)
  }
  if (s.footer) {
    L.push({ kind: 'divider' })
    center(s.footer)
  }
  L.push({ kind: 'feed', lines: 4 })
  return L
}
