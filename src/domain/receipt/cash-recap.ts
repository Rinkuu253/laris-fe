import { formatRupiah } from '@/core/lib/money'
import { clock, longDate } from '@/core/lib/date'
import type { ReceiptLine } from '../services/printer'
import { ReceiptBuilder } from './builder'

export interface CashRecapInput {
  outletName: string
  printedAt: Date
  cashierName: string | null
  shiftOpenedAt: string | null
  sales: { cash: number; qris: number; edc: number; ojol: number; total: number }
  openingCash: number
  cashIn: number
  cashOut: number
  expectedCash: number
  actualCash: number
}

/** Rekap kas shift untuk printer thermal 58mm. */
export function buildCashRecap(i: CashRecapInput): ReceiptLine[] {
  const diff = i.actualCash - i.expectedCash
  const r = new ReceiptBuilder()
  r.title(i.outletName)
  r.center('REKAP KAS SHIFT', { bold: true })
  r.center(`${longDate(i.printedAt)} ${clock(i.printedAt)}`)
  r.divider()
  r.pair('Petugas', i.cashierName ?? '-')
  r.pair('Mulai', i.shiftOpenedAt ? clock(new Date(i.shiftOpenedAt)) : '-')
  r.divider()
  r.pair('Tunai', formatRupiah(i.sales.cash))
  r.pair('QRIS', formatRupiah(i.sales.qris))
  r.pair('Kartu EDC', formatRupiah(i.sales.edc))
  if (i.sales.ojol > 0) r.pair('Ojek Online', formatRupiah(i.sales.ojol))
  r.pair('Total Penjualan', formatRupiah(i.sales.total), { bold: true })
  r.divider()
  r.pair('Modal Awal', formatRupiah(i.openingCash))
  r.pair('+ Tunai', formatRupiah(i.sales.cash))
  if (i.cashIn > 0) r.pair('+ Kas Masuk', formatRupiah(i.cashIn))
  if (i.cashOut > 0) r.pair('- Kas Keluar', formatRupiah(i.cashOut))
  r.pair('Seharusnya', formatRupiah(i.expectedCash))
  r.pair('Fisik di Laci', formatRupiah(i.actualCash))
  r.total('Selisih', diff === 0 ? 'Rp0 (Pas)' : `${diff > 0 ? '+' : '-'}${formatRupiah(Math.abs(diff))}`)
  return r.feed(4).build()
}
