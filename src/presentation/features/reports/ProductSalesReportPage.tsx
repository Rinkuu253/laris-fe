import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Button, Card, Icon } from '../../components/ui'
import { DateRangePicker } from '../../components/ui/DateRangePicker'
import { AdminPageHeader } from '../../components/layout/AdminHeaderContext'
import { container } from '@/di/container'
import { lineTotal } from '@/domain/usecases/calculate-totals'
import { formatRupiah } from '@/core/lib/money'
import { isoDate } from '@/core/lib/date'
import { formatRangeReadable, useReportDateStore } from '../../stores/report-date-store'
import { useBilingual, useT } from '../../i18n/useT'
import { LocalOnlyNotice } from './LocalOnlyNotice'
import { useServerReport } from './useServerReport'
import { downloadXlsx } from './xlsx'
import { productRowsFromServer } from '@/domain/usecases/reports'

interface ProductRow {
  key: string
  name: string
  category: string
  unit: string
  sold: number
  gross: number
  service: number
  tax: number
  sales: number
}

type SortBy = 'sold' | 'sales' | 'name'

/**
 * Laporan > Penjualan Per Produk:
 * - Filter tanggal, cari produk, urutkan + 5 kartu KPI terkunci di atas
 * - Hanya tabel yang di-scroll dengan header kolom menempel
 */
export function ProductSalesReportPage() {
  const t = useT()
  const bi = useBilingual()
  const c = container()
  const { from, to } = useReportDateStore()
  const [query, setQuery] = useState('')
  const [sortBy, setSortBy] = useState<SortBy>('sold')

  const ordersRaw = useLiveQuery(() => c.orders.all(), [])
  const categoriesRaw = useLiveQuery(() => c.catalog.categories(), [])
  const menuRaw = useLiveQuery(() => c.catalog.menuItems(), [])

  const server = useServerReport((r) => r.products(from, to), `${from}:${to}`)

  const localRows = useMemo<ProductRow[]>(() => {
    const orders = (ordersRaw ?? []).filter((o) => {
      const d = isoDate(new Date(o.paidAt))
      return d >= from && d <= to
    })
    const cats = categoriesRaw ?? []
    const menu = menuRaw ?? []
    const menuCatMap = new Map(menu.map((m) => [m.id, m.categoryId]))
    const catNameMap = new Map(cats.map((ct) => [ct.id, ct.name]))

    const bucket = new Map<string, ProductRow>()
    for (const o of orders) {
      const orderLineGross = o.lines.reduce((s, l) => s + lineTotal(l), 0)
      for (const l of o.lines) {
        const lt = lineTotal(l)
        const share = orderLineGross > 0 ? lt / orderLineGross : 0
        const isManual = l.isCustom || !l.menuItemId
        const key = isManual ? 'manual' : l.menuItemId!
        const name = isManual ? 'Transaksi Manual' : l.name
        const catId = isManual ? null : (menuCatMap.get(l.menuItemId!) ?? null)
        const category = isManual ? 'Transaksi Manual' : (catId ? (catNameMap.get(catId) ?? 'Lainnya') : 'Lainnya')
        let row = bucket.get(key)
        if (!row) {
          row = { key, name, category, unit: isManual ? '-' : 'Pcs', sold: 0, gross: 0, service: 0, tax: 0, sales: 0 }
          bucket.set(key, row)
        }
        const svcPart = Math.round(o.serviceCharge * share)
        const taxPart = Math.round((o.taxIncluded ? 0 : o.tax) * share)
        row.sold += l.qty
        row.gross += lt
        row.service += svcPart
        row.tax += taxPart
        row.sales += lt + svcPart + taxPart
      }
    }

    return [...bucket.values()]
  }, [ordersRaw, categoriesRaw, menuRaw, from, to])

  const rows = useMemo<ProductRow[]>(() => {
    const kw = query.trim().toLowerCase()
    const list = (server.data ? productRowsFromServer(server.data) : localRows).filter(
      (r) => !kw || r.name.toLowerCase().includes(kw) || r.category.toLowerCase().includes(kw),
    )

    if (sortBy === 'sold') list.sort((a, b) => b.sold - a.sold)
    else if (sortBy === 'sales') list.sort((a, b) => b.sales - a.sales)
    else list.sort((a, b) => a.name.localeCompare(b.name, 'id'))

    return list
  }, [server.data, localRows, query, sortBy])

  const totals = useMemo(
    () =>
      rows.reduce(
        (acc, r) => ({
          sold: acc.sold + r.sold,
          gross: acc.gross + r.gross,
          service: acc.service + r.service,
          tax: acc.tax + r.tax,
          sales: acc.sales + r.sales,
        }),
        { sold: 0, gross: 0, service: 0, tax: 0, sales: 0 },
      ),
    [rows],
  )

  const handleExport = () => {
    downloadXlsx(
      `penjualan-per-produk_${from}_${to}.xlsx`,
      'Penjualan Per Produk',
      ['Produk', 'Kategori', 'Terjual', 'Satuan', 'Penjualan Kotor', 'Biaya Layanan', 'Pajak', 'Penjualan'],
      rows.map((r) => [r.name, r.category, r.sold, r.unit, r.gross, r.service, r.tax, r.sales]),
    )
  }

  return (
    <div className="mx-auto flex max-w-[1200px] flex-col gap-2.5 md:h-[calc(100dvh-56px-28px)] md:overflow-hidden lg:h-[calc(100dvh-64px-48px)] lg:gap-3">
      <AdminPageHeader
        title={t('nav.repProduct')}
        subtitle={`${formatRangeReadable(from, to)} · ${bi('Performa penjualan tiap menu termasuk add-on dan transaksi manual.', 'Sales performance per item including add-ons and manual transactions.')}`}
        actions={
          <Button variant="secondary" size="sm" onClick={handleExport} disabled={rows.length === 0}>
            <Icon name="download" size={15} /> Export
          </Button>
        }
      />

      <LocalOnlyNotice show={server.failed} />

      <div className="flex flex-none flex-wrap items-center gap-2">
        <DateRangePicker compact />
        <label className="flex h-9 min-w-[160px] flex-1 items-center gap-2 rounded-control border border-line bg-card px-3 lg:h-10">
          <Icon name="search" size={15} className="text-ink-muted" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={bi('Cari Produk...', 'Search products...')}
            className="h-full min-w-0 flex-1 border-0 bg-transparent text-xs text-ink outline-none"
          />
        </label>
        <select
          aria-label={bi('Urutkan berdasarkan', 'Sort by')}
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as SortBy)}
          className="h-9 cursor-pointer rounded-control border border-line bg-card px-3 text-xs font-semibold text-ink outline-none focus:border-brand lg:h-10"
        >
          <option value="sold">{bi('Urutkan: Terlaris', 'Sort: Best selling')}</option>
          <option value="sales">{bi('Urutkan: Penjualan Tertinggi', 'Sort: Highest sales')}</option>
          <option value="name">{bi('Urutkan: Nama A–Z', 'Sort: Name A–Z')}</option>
        </select>
      </div>

      <div className="grid flex-none grid-cols-2 gap-2 md:grid-cols-5 lg:gap-2.5">
        <MiniKpi label={bi('Produk Terjual', 'Items Sold')} value={totals.sold.toLocaleString('id-ID')} />
        <MiniKpi label={bi('Total Penjualan Kotor', 'Total Gross Sales')} value={formatRupiah(totals.gross)} />
        <MiniKpi label={bi('Total Biaya Layanan', 'Total Service Charge')} value={formatRupiah(totals.service)} />
        <MiniKpi label={bi('Total Pajak', 'Total Tax')} value={formatRupiah(totals.tax)} />
        <MiniKpi label={bi('Total Penjualan', 'Total Sales')} value={formatRupiah(totals.sales)} highlight />
      </div>

      <div className="flex-none text-[11px] text-ink-muted">
        {bi('*Jumlah total sudah termasuk perhitungan add-on item (jika aktif).', '*Totals include item add-on amounts (when enabled).')}
      </div>

      <Card className="scroll-touch min-h-0 flex-1 overflow-auto p-0">
        <table className="w-full min-w-[780px] border-collapse text-sm">
          <thead className="sticky top-0 z-10 bg-page">
            <tr className="border-b border-line text-left text-xs text-ink-muted">
              <th className="px-4 py-3 font-bold">{bi('Produk', 'Product')}</th>
              <th className="px-3 py-3 font-bold">{bi('Kategori', 'Category')}</th>
              <th className="px-3 py-3 text-right font-bold">{bi('Terjual', 'Sold')}</th>
              <th className="px-3 py-3 font-bold">{bi('Satuan', 'Unit')}</th>
              <th className="px-3 py-3 text-right font-bold">{bi('Penjualan Kotor', 'Gross Sales')}</th>
              <th className="px-3 py-3 text-right font-bold">{bi('Biaya Layanan', 'Service Charge')}</th>
              <th className="px-3 py-3 text-right font-bold">{bi('Pajak', 'Tax')}</th>
              <th className="px-4 py-3 text-right font-bold">{bi('Penjualan', 'Sales')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line-soft">
            {rows.map((r) => (
              <tr key={r.key}>
                <td className="max-w-[240px] truncate px-4 py-2.5 font-bold text-ink" title={r.name}>
                  {r.name}
                </td>
                <td className="px-3 py-2.5 text-ink-soft">{r.category}</td>
                <td className="px-3 py-2.5 text-right font-semibold text-ink">{r.sold.toLocaleString('id-ID')}</td>
                <td className="px-3 py-2.5 text-ink-muted">{r.unit}</td>
                <td className="px-3 py-2.5 text-right text-ink-soft">{formatRupiah(r.gross)}</td>
                <td className="px-3 py-2.5 text-right text-ink-soft">{formatRupiah(r.service)}</td>
                <td className="px-3 py-2.5 text-right text-ink-soft">{formatRupiah(r.tax)}</td>
                <td className="px-4 py-2.5 text-right font-extrabold text-ink">{formatRupiah(r.sales)}</td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={8} className="px-4 py-10 text-center text-sm text-ink-muted">
                  {bi('Belum ada data penjualan produk pada rentang tanggal ini.', 'No product sales data in this date range.')}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </Card>
    </div>
  )
}

function MiniKpi({ label, value, highlight }: { label: string; value: string; highlight?: boolean }) {
  return (
    <Card className="px-2.5 py-1.5 lg:px-3.5 lg:py-2.5">
      <div className="truncate text-[10.5px] font-semibold text-ink-muted lg:text-[11px]">{label}</div>
      <div
        className={
          highlight
            ? 'mt-0.5 truncate text-sm font-extrabold text-brand lg:text-base'
            : 'mt-0.5 truncate text-sm font-extrabold text-ink lg:text-base'
        }
      >
        {value}
      </div>
    </Card>
  )
}
