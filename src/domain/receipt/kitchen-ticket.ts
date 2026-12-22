import { clock } from '@/core/lib/date'
import { channelLabel, orderTypeLabel, type PaidOrder } from '../entities/order'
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

  for (const line of order.lines) {
    r.hanging(`${line.qty}x `, line.name, { bold: true, tall: true })
    for (const a of line.addons) r.hanging('   + ', a.name)
    if (line.note) r.hanging('   * ', line.note, { bold: true })
  }
  r.divider()
  r.pair('Jumlah item', String(order.lines.reduce((sum, l) => sum + l.qty, 0)), { bold: true })
  return r.feed(4).build()
}
