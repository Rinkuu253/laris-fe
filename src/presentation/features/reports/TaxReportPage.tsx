import { useEffect, useMemo } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Button, Card, Icon } from '../../components/ui'
import { DateRangePicker } from '../../components/ui/DateRangePicker'
import { container } from '@/di/container'
import { formatRupiah } from '@/core/lib/money'
import { isoDate } from '@/core/lib/date'
import { useTaxStore } from '../../stores/tax-store'
import { formatRangeReadable, useReportDateStore } from '../../stores/report-date-store'
import { downloadXlsx } from './xlsx'

interface TaxReportRow {
  key: string
  name: string
  pct: number
  amount: number
}

/**
 * Laporan > Laporan Pajak:
 * - Mengakumulasi pajak & biaya layanan yang benar-benar diterima dari transaksi lunas pada rentang tanggal
 * - Tersinkron langsung dengan daftar pajak di Produk -> Pajak
 */
export function TaxReportPage() {
  const c = container()
  const { from, to } = useReportDateStore()
  const taxRules = useTaxStore((s) => s.rules)
  const ensureSeeded = useTaxStore((s) => s.ensureSeeded)

  const ordersRaw = useLiveQuery(() => c.orders.all(), [])
  const menuRaw = useLiveQuery(() => c.catalog.menuItems(), [])

  useEffect(() => {
    if (menuRaw && menuRaw.length > 0) ensureSeeded(menuRaw.map((m) => m.id))
  }, [menuRaw, ensureSeeded])

  const rows = useMemo<TaxReportRow[]>(() => {
    const orders = (ordersRaw ?? []).filter((o) => {
      const d = isoDate(new Date(o.paidAt))
      return d >= from && d <= to
    })

    const map = new Map<string, TaxReportRow>()
    // Pastikan pajak aktif dari Produk -> Pajak tetap tampil meski nilainya masih Rp0
    for (const r of taxRules.filter((t) => t.active)) {
      map.set(r.id, { key: r.id, name: r.name, pct: r.pct, amount: 0 })
    }

    for (const o of orders) {
      if (o.taxBreakdown && o.taxBreakdown.length > 0) {
        for (const tb of o.taxBreakdown) {
          const cur = map.get(tb.taxId) ?? { key: tb.taxId, name: tb.name, pct: tb.pct, amount: 0 }
          cur.amount += tb.amount
          map.set(tb.taxId, cur)
        }
      } else {
        // Fallback untuk transaksi lama sebelum taxBreakdown ditambahkan
        if (o.serviceCharge > 0) {
          const cur = map.get('legacy-service') ?? { key: 'legacy-service', name: 'Service', pct: 5, amount: 0 }
          cur.amount += o.serviceCharge
          map.set('legacy-service', cur)
        }
        if (o.tax > 0) {
          const cur = map.get('legacy-tax') ?? { key: 'legacy-tax', name: 'Pajak (PB1/PPN)', pct: 10, amount: 0 }
          cur.amount += o.tax
          map.set('legacy-tax', cur)
        }
      }
    }

    return [...map.values()]
  }, [ordersRaw, taxRules, from, to])

  const totalReceived = useMemo(() => rows.reduce((s, r) => s + r.amount, 0), [rows])

  const handleExport = () => {
    downloadXlsx(
      `laporan-pajak_${from}_${to}.xlsx`,
      'Laporan Pajak',
      ['Nama Pajak', 'Persentase Pajak', 'Pajak Diterima'],
      [...rows.map((r) => [r.name, `${r.pct}%`, r.amount]), ['Total Pajak Diterima', '', totalReceived]],
    )
  }

  return (
    <div className="mx-auto flex max-w-[1200px] flex-col gap-2 md:h-[calc(100dvh-48px-24px)] md:overflow-hidden lg:h-[calc(100dvh-64px-48px)] lg:gap-3.5">
      <header className="flex flex-none flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 lg:flex-col">
          <h1 className="m-0 text-base font-extrabold tracking-tight lg:text-2xl">Laporan Pajak</h1>
          <span className="truncate text-[11px] text-ink-muted lg:text-xs">
            {formatRangeReadable(from, to)} · Rekap total pajak &amp; biaya layanan yang diterima selama periode.
          </span>
        </div>
        <div className="flex items-center gap-2">
          <DateRangePicker compact />
          <Button variant="secondary" size="sm" onClick={handleExport} disabled={rows.length === 0}>
            <Icon name="download" size={15} /> Export
          </Button>
        </div>
      </header>

      <Card className="scroll-touch min-h-0 flex-1 overflow-auto p-0">
        <table className="w-full min-w-[520px] border-collapse text-sm">
          <thead className="sticky top-0 z-10 bg-page">
            <tr className="border-b border-line text-left text-xs text-ink-muted">
              <th className="px-4 py-3 font-bold">Nama Pajak</th>
              <th className="px-4 py-3 font-bold">Persentase Pajak</th>
              <th className="px-4 py-3 text-right font-bold">Pajak Diterima</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line-soft">
            {rows.map((r) => (
              <tr key={r.key}>
                <td className="px-4 py-3.5 font-bold text-ink">{r.name}</td>
                <td className="px-4 py-3.5 text-ink-soft">{r.pct}%</td>
                <td className="px-4 py-3.5 text-right font-semibold text-ink">{formatRupiah(r.amount)}</td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={3} className="px-4 py-10 text-center text-sm text-ink-muted">
                  Belum ada pajak aktif. Atur di menu <strong>Produk → Pajak</strong>.
                </td>
              </tr>
            )}
            <tr className="bg-page">
              <td colSpan={2} className="px-4 py-3.5 font-extrabold text-ink">
                Total Pajak Diterima
              </td>
              <td className="px-4 py-3.5 text-right text-base font-extrabold text-brand">
                {formatRupiah(totalReceived)}
              </td>
            </tr>
          </tbody>
        </table>
      </Card>
    </div>
  )
}
