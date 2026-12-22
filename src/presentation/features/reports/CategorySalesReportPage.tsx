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
import { categoryRowsFromProducts } from '@/domain/usecases/reports'

interface CategoryRow {
  id: string
  name: string
  sold: number
  gross: number
  service: number
  tax: number
  sales: number
}

/**
 * Laporan > Penjualan Per Kategori:
 * - Filter rentang tanggal & dropdown kategori + 5 kartu KPI terkunci di atas
 * - Hanya bagian tabel yang di-scroll dengan header kolom menempel
 * - Termasuk baris Transaksi Manual dari item custom / tab Manual
 */
export function CategorySalesReportPage() {
  const t = useT()
  const bi = useBilingual()
  const c = container()
  const { from, to } = useReportDateStore()
  const [catFilter, setCatFilter] = useState('all')

  const ordersRaw = useLiveQuery(() => c.orders.all(), [])
  const categoriesRaw = useLiveQuery(() => c.catalog.categories(), [])
  const menuRaw = useLiveQuery(() => c.catalog.menuItems(), [])

  const server = useServerReport((r) => r.products(from, to), `${from}:${to}`)

  const localRows = useMemo<CategoryRow[]>(() => {
    const orders = (ordersRaw ?? []).filter((o) => {
      const d = isoDate(new Date(o.paidAt))
      return d >= from && d <= to
    })
    const cats = categoriesRaw ?? []
    const menu = menuRaw ?? []
    const menuCatMap = new Map(menu.map((m) => [m.id, m.categoryId]))
    const catNameMap = new Map(cats.map((ct) => [ct.id, ct.name]))

    const bucket = new Map<string, CategoryRow>()
    const ensure = (id: string, name: string) => {
      let row = bucket.get(id)
      if (!row) {
        row = { id, name, sold: 0, gross: 0, service: 0, tax: 0, sales: 0 }
        bucket.set(id, row)
      }
      return row
    }

    for (const o of orders) {
      const orderLineGross = o.lines.reduce((s, l) => s + lineTotal(l), 0)
      for (const l of o.lines) {
        const lt = lineTotal(l)
        const share = orderLineGross > 0 ? lt / orderLineGross : 0
        const isManual = l.isCustom || !l.menuItemId
        const catId = isManual ? 'manual' : (menuCatMap.get(l.menuItemId!) ?? 'uncategorized')
        const catLabel = isManual ? 'Transaksi Manual' : (catNameMap.get(catId) ?? 'Lainnya')
        const row = ensure(catId, catLabel)
        const svcPart = Math.round(o.serviceCharge * share)
        const taxPart = Math.round((o.taxIncluded ? 0 : o.tax) * share)
        row.sold += l.qty
        row.gross += lt
        row.service += svcPart
        row.tax += taxPart
        row.sales += lt + svcPart + taxPart
      }
    }

    return [...bucket.values()].sort((a, b) => {
      if (a.id === 'manual') return -1
      if (b.id === 'manual') return 1
      return b.sales - a.sales
    })
  }, [ordersRaw, categoriesRaw, menuRaw, from, to])
  const rows = useMemo(() => (server.data ? categoryRowsFromProducts(server.data) : localRows), [server.data, localRows])

  const filtered = useMemo(
    () => (catFilter === 'all' ? rows : rows.filter((r) => r.id === catFilter)),
    [rows, catFilter],
  )

  const totals = useMemo(
    () =>
      filtered.reduce(
        (acc, r) => ({
          sold: acc.sold + r.sold,
          gross: acc.gross + r.gross,
          service: acc.service + r.service,
          tax: acc.tax + r.tax,
          sales: acc.sales + r.sales,
        }),
        { sold: 0, gross: 0, service: 0, tax: 0, sales: 0 },
      ),
    [filtered],
  )

  const handleExport = () => {
    downloadXlsx(
      `penjualan-per-kategori_${from}_${to}.xlsx`,
      'Penjualan Per Kategori',
      ['Kategori', 'Terjual', 'Penjualan Kotor', 'Biaya Layanan', 'Pajak', 'Penjualan'],
      filtered.map((r) => [r.name, r.sold, r.gross, r.service, r.tax, r.sales]),
    )
  }

  return (
    <div className="mx-auto flex max-w-[1200px] flex-col gap-2.5 md:h-[calc(100dvh-56px-28px)] md:overflow-hidden lg:h-[calc(100dvh-64px-48px)] lg:gap-3.5">
      <AdminPageHeader
        title={t('nav.repCategory')}
        subtitle={`${formatRangeReadable(from, to)} · ${bi('Rincian produk terjual, penjualan kotor, biaya layanan, dan pajak per kategori.', 'Breakdown of items sold, gross sales, service charge, and tax by category.')}`}
        actions={
          <Button variant="secondary" size="sm" onClick={handleExport} disabled={filtered.length === 0}>
            <Icon name="download" size={15} /> Export
          </Button>
        }
      />

      <LocalOnlyNotice show={server.failed} />

      {/* Filter Bar (terkunci di atas) */}
      <div className="flex flex-none flex-wrap items-center gap-2">
        <DateRangePicker compact />
        <select
          aria-label={bi('Pilih kategori', 'Select category')}
          value={catFilter}
          onChange={(e) => setCatFilter(e.target.value)}
          className="h-9 cursor-pointer rounded-control border border-line bg-card px-3 text-xs font-semibold text-ink outline-none focus:border-brand lg:h-10"
        >
          <option value="all">{bi('Semua Kategori', 'All Categories')}</option>
          {rows.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </select>
      </div>

      {/* 5 KPI Strip (1 baris di tablet & PC, terkunci di atas) */}
      <div className="grid flex-none grid-cols-2 gap-2 md:grid-cols-5 lg:gap-2.5">
        <MiniKpi label={bi('Produk Terjual', 'Items Sold')} value={totals.sold.toLocaleString('id-ID')} />
        <MiniKpi label={bi('Total Penjualan Kotor', 'Total Gross Sales')} value={formatRupiah(totals.gross)} />
        <MiniKpi label={bi('Total Biaya Layanan', 'Total Service Charge')} value={formatRupiah(totals.service)} />
        <MiniKpi label={bi('Total Pajak', 'Total Tax')} value={formatRupiah(totals.tax)} />
        <MiniKpi label={bi('Total Penjualan', 'Total Sales')} value={formatRupiah(totals.sales)} highlight />
      </div>

      {/* Tabel (hanya bagian ini yang di-scroll) */}
      <Card className="scroll-touch min-h-0 flex-1 overflow-auto p-0">
        <table className="w-full min-w-[680px] border-collapse text-sm">
          <thead className="sticky top-0 z-10 bg-page">
            <tr className="border-b border-line text-left text-xs text-ink-muted">
              <th className="px-4 py-3 font-bold">{bi('Kategori', 'Category')}</th>
              <th className="px-3 py-3 text-right font-bold">{bi('Terjual', 'Sold')}</th>
              <th className="px-3 py-3 text-right font-bold">{bi('Penjualan Kotor', 'Gross Sales')}</th>
              <th className="px-3 py-3 text-right font-bold">{bi('Biaya Layanan', 'Service Charge')}</th>
              <th className="px-3 py-3 text-right font-bold">{bi('Pajak', 'Tax')}</th>
              <th className="px-4 py-3 text-right font-bold">{bi('Penjualan', 'Sales')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line-soft">
            {filtered.map((r) => (
              <tr key={r.id}>
                <td className="px-4 py-3 font-bold text-ink">{r.name}</td>
                <td className="px-3 py-3 text-right font-semibold text-ink">{r.sold.toLocaleString('id-ID')}</td>
                <td className="px-3 py-3 text-right text-ink-soft">{formatRupiah(r.gross)}</td>
                <td className="px-3 py-3 text-right text-ink-soft">{formatRupiah(r.service)}</td>
                <td className="px-3 py-3 text-right text-ink-soft">{formatRupiah(r.tax)}</td>
                <td className="px-4 py-3 text-right font-extrabold text-ink">{formatRupiah(r.sales)}</td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-sm text-ink-muted">
                  {bi('Belum ada penjualan pada rentang tanggal ini.', 'No sales in this date range.')}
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
