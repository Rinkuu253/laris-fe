import { clock } from '@/core/lib/date'
import { channelLabel, orderTypeLabel, type OrderLine, type OrderType, type PaidOrder } from '../entities/order'
import type { ReceiptLine } from '../services/printer'
import { ReceiptBuilder } from './builder'
import { COLS_58 } from './layout'

/**
 * Cetak pesanan untuk chef/barista: tanpa logo, identitas outlet, dan harga.
 * Nomor urut serta meja/kanal dicetak besar supaya terbaca dari jauh.
 */
export function buildKitchenTicket(order: PaidOrder, width = COLS_58): ReceiptLine[] {
  const r = new ReceiptBuilder(width)
  // KSR1-20261222-0043: kode perangkat dan urutan saja; urutan bisa sama di perangkat lain.
  const parts = order.number.split('-')
  const seq = parts.at(-1) ?? order.number
  const device = parts.length > 2 ? `${parts.slice(0, -2).join('-')} · ` : ''
  const type = order.channel ? channelLabel[order.channel] : orderTypeLabel[order.orderType]

  r.center('PESANAN', { bold: true })
  r.center(`#${seq}`, { bold: true, big: true })
  r.center((order.table ? `Meja ${order.table}` : type).toUpperCase(), { bold: true, big: true })
  if (order.table) r.center(type)
  r.center(`${device}${clock(new Date(order.paidAt))}`)
  r.divider()

  return itemsAndFeed(r, order.lines)
}

export interface BillTicketInput {
  customerName: string
  table: string | null
  orderType: OrderType
  lines: OrderLine[]
  /** true = item tambahan untuk bill yang sudah pernah dikirim ke dapur. */
  addition: boolean
}

/** Cetak pesanan open bill saat disimpan: belum ada nomor struk, jadi meja atau nama yang dicetak besar. */
export function buildBillTicket(bill: BillTicketInput, now = new Date(), width = COLS_58): ReceiptLine[] {
  const r = new ReceiptBuilder(width)
  r.center(bill.addition ? 'TAMBAHAN PESANAN' : 'PESANAN', { bold: true })
  r.center((bill.table ? `Meja ${bill.table}` : bill.customerName).toUpperCase(), { bold: true, big: true })
  if (bill.table && bill.customerName !== `Meja ${bill.table}`) r.center(bill.customerName)
  r.center(orderTypeLabel[bill.orderType])
  r.center(clock(now))
  r.divider()
  return itemsAndFeed(r, bill.lines)
}

function itemsAndFeed(r: ReceiptBuilder, lines: OrderLine[]): ReceiptLine[] {
  for (const line of lines) {
    r.hanging(`${line.qty}x `, line.name, { bold: true, tall: true })
    for (const a of line.addons) r.hanging('   + ', a.name)
    if (line.note) r.hanging('   * ', line.note, { bold: true })
  }
  r.divider()
  r.pair('Jumlah item', String(lines.reduce((sum, l) => sum + l.qty, 0)), { bold: true })
  return r.feed(4).build()
}
