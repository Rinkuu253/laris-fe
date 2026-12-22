import type { ProductReportRow, TaxReportServerRow } from '../entities/report'
import type { TaxRule } from '../entities/tax'

export interface SalesSums {
  sold: number
  gross: number
  service: number
  tax: number
  sales: number
}

export const MANUAL_LABEL = 'Transaksi Manual'

const add = (a: SalesSums, b: SalesSums) => {
  a.sold += b.sold
  a.gross += b.gross
  a.service += b.service
  a.tax += b.tax
  a.sales += b.sales
}

export function productRowsFromServer(rows: ProductReportRow[]) {
  return rows.map((r) => ({
    key: r.isManual ? 'manual' : (r.menuItemId ?? r.name),
    name: r.isManual ? MANUAL_LABEL : r.name,
    category: r.isManual ? MANUAL_LABEL : (r.categoryName ?? 'Lainnya'),
    unit: r.isManual ? '-' : 'Pcs',
    sold: r.sold,
    gross: r.gross,
    service: r.service,
    tax: r.tax,
    sales: r.sales,
  }))
}

/** Laporan per kategori = jumlah baris produk per kategori. Manual dulu, lalu penjualan terbesar. */
export function categoryRowsFromProducts(rows: ProductReportRow[]) {
  const bucket = new Map<string, SalesSums & { id: string; name: string }>()
  for (const r of rows) {
    const id = r.isManual ? 'manual' : (r.categoryId ?? 'uncategorized')
    let row = bucket.get(id)
    if (!row) {
      row = { id, name: r.isManual ? MANUAL_LABEL : (r.categoryName ?? 'Lainnya'), sold: 0, gross: 0, service: 0, tax: 0, sales: 0 }
      bucket.set(id, row)
    }
    add(row, r)
  }
  return [...bucket.values()].sort((a, b) => (a.id === 'manual' ? -1 : b.id === 'manual' ? 1 : b.sales - a.sales))
}

/** Baris pajak dari server, ditambah aturan aktif yang belum menerima apa pun (Rp0). */
export function taxRowsFromServer(rows: TaxReportServerRow[], rules: TaxRule[]) {
  const seen = new Set(rows.map((r) => r.name.toLowerCase()))
  return [
    ...rows.map((r) => ({ key: `${r.name}|${r.pct}|${r.included}`, name: r.name, pct: r.pct, amount: r.amount })),
    ...rules.filter((r) => r.active && !seen.has(r.name.toLowerCase())).map((r) => ({ key: r.id, name: r.name, pct: r.pct, amount: 0 })),
  ]
}
