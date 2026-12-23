/**
 * Modul cetak struk 58mm Laris. Lihat docs/cetak-struk-58mm.md.
 *
 * - layout: aturan lebar kertas, wrapText, pairLine
 * - builder: ReceiptBuilder untuk menyusun dokumen cetak apa pun
 * - documents: struk penjualan, kepala struk, cetak pesanan dapur, rekap kas shift
 */
export type { ReceiptLine } from '../services/printer'
export { PAPER_58, COLS_58, wrapText, pairLine } from './layout'
export { ReceiptBuilder } from './builder'
export { buildReceipt, receiptHeader, type OutletLines } from './sales-receipt'
export { buildBillTicket, buildKitchenTicket, type BillTicketInput } from './kitchen-ticket'
export { buildCashRecap, type CashRecapInput } from './cash-recap'
