import { useEffect, useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Card, CardTitle, Pill } from '../../components/ui'
import { DateRangePicker } from '../../components/ui/DateRangePicker'
import { AdminPageHeader } from '../../components/layout/AdminHeaderContext'
import { container } from '@/di/container'
import type { DashboardSummary } from '@/domain/entities/dashboard'
import { channelLabel, type PaidOrder } from '@/domain/entities/order'
import { netRevenue, summarize } from '@/domain/usecases/dashboard'
import { formatRupiah } from '@/core/lib/money'
import { isoDate } from '@/core/lib/date'
import { errorMessage } from '@/core/lib/result'
import { ErrorBox } from '../auth/LoginPage'
import { cn } from '@/core/lib/cn'
import { useBilingual, useLang, useLocale, useT } from '../../i18n/useT'
import {
  addDaysLocal,
  dayCountBetween,
  formatRangeReadable,
  parseIsoLocal,
  useReportDateStore,
} from '../../stores/report-date-store'

const DAY_NAMES_ID = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu']
const DAY_NAMES_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const MONTHS_SHORT_ID = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']
const MONTHS_SHORT_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/**
 * Halaman Ringkasan penjualan (PC & Tablet):
 * - Pemilih rentang tanggal 2 bulan + preset (tersinkron dengan semua halaman Laporan)
 * - 1 layar penuh tanpa scroll di tablet (md:h-[calc(100dvh-56px-32px)]) & leluasa di PC
 * - 4 KPI (Omzet, Transaksi, Total produk terjual, Item custom)
 * - Grafik "Tren" adaptif sesuai rentang tanggal + Menu terlaris
 * - Metode bayar & Kanal ojol + kartu Wawasan 4 baris
 */
export function DashboardPage() {
  const t = useT()
  const lang = useLang()
  const bi = useBilingual()
  const locale = useLocale()
  const c = container()
  const { from, to } = useReportDateStore()
  const allOrdersRaw = useLiveQuery(() => c.orders.all(), [])
  const allOrders = useMemo(() => allOrdersRaw ?? [], [allOrdersRaw])

  const [remoteData, setRemoteData] = useState<DashboardSummary | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    container()
      .admin.dashboard(from, to)
      .then((d) => {
        if (!alive) return
        setError(null)
        setRemoteData(d)
      })
      .catch((e) => alive && setError(errorMessage(e)))
    return () => {
      alive = false
    }
  }, [from, to])

  const periodDays = dayCountBetween(from, to)

  // Filter pesanan nyata di perangkat untuk menghitung total produk terjual, tren adaptif, dan wawasan.
  const rangeOrders = useMemo(
    () =>
      allOrders.filter((o) => {
        const d = isoDate(new Date(o.paidAt))
        return d >= from && d <= to
      }),
    [allOrders, from, to],
  )

  const prevOrders = useMemo(() => {
    const prevEnd = addDaysLocal(parseIsoLocal(from), -1)
    const prevStart = addDaysLocal(prevEnd, -(periodDays - 1))
    const pFrom = isoDate(prevStart)
    const pTo = isoDate(prevEnd)
    return allOrders.filter((o) => {
      const d = isoDate(new Date(o.paidAt))
      return d >= pFrom && d <= pTo
    })
  }, [allOrders, from, periodDays])

  const localSummary = useMemo(() => summarize(rangeOrders, from, to, prevOrders), [rangeOrders, from, to, prevOrders])
  const data = remoteData && remoteData.trxCount >= localSummary.trxCount ? remoteData : localSummary

  const totalProductsSold = useMemo(() => {
    if (rangeOrders.length > 0) {
      return rangeOrders.reduce((s, o) => s + o.lines.reduce((ls, l) => ls + l.qty, 0), 0)
    }
    return data.topItems.reduce((s, it) => s + it.qty, 0)
  }, [rangeOrders, data.topItems])

  // Wawasan 4 baris
  const insights = useMemo(() => {
    const avgPerDay = Math.round(data.omzet / periodDays)
    const avgPerTrx = data.trxCount > 0 ? Math.round(data.omzet / data.trxCount) : 0

    // Hari paling ramai
    const dowTotals = new Map<number, number>()
    const hourTotals = new Map<number, number>()
    for (const o of rangeOrders) {
      const dt = new Date(o.paidAt)
      dowTotals.set(dt.getDay(), (dowTotals.get(dt.getDay()) ?? 0) + 1)
      hourTotals.set(dt.getHours(), (hourTotals.get(dt.getHours()) ?? 0) + 1)
    }
    if (dowTotals.size === 0 && data.heatmap.length > 0) {
      for (const cell of data.heatmap) {
        dowTotals.set(cell.dow, (dowTotals.get(cell.dow) ?? 0) + cell.count)
        hourTotals.set(cell.hour, (hourTotals.get(cell.hour) ?? 0) + cell.count)
      }
    }
    let bestDow: number | null = null
    let bestDowVal = -1
    for (const [dow, v] of dowTotals) {
      if (v > bestDowVal) {
        bestDowVal = v
        bestDow = dow
      }
    }
    let bestHour: number | null = null
    let bestHourVal = -1
    for (const [h, v] of hourTotals) {
      if (v > bestHourVal) {
        bestHourVal = v
        bestHour = h
      }
    }
    const dayNames = lang === 'en' ? DAY_NAMES_EN : DAY_NAMES_ID
    return {
      avgPerDay,
      avgPerTrx,
      busiestDay: bestDow !== null ? dayNames[bestDow] : '—',
      busiestHour: bestHour !== null ? `${String(bestHour).padStart(2, '0')}:00` : '—',
    }
  }, [data, periodDays, rangeOrders, lang])

  // Grafik Tren adaptif sesuai rentang tanggal
  const trendChart = useMemo(
    () => buildAdaptiveTrend(rangeOrders, data.daily, from, to, periodDays, lang),
    [rangeOrders, data.daily, from, to, periodDays, lang],
  )

  const paymentTotal = data.payments.reduce((s, p) => s + p.amount, 0)
  const topMax = Math.max(1, ...data.topItems.map((i) => i.qty))

  return (
    <div className="mx-auto flex max-w-[1220px] flex-col gap-2.5 md:h-[calc(100dvh-56px-28px)] md:overflow-y-auto [@media(min-height:460px)]:md:overflow-hidden lg:h-[calc(100dvh-64px-48px)] lg:gap-3">
      <AdminPageHeader
        title={t('nav.summary')}
        subtitle={`${formatRangeReadable(from, to)} · ${bi('Performa penjualan outlet', 'Outlet sales performance')}`}
        actions={
          <>
            {data.unsyncedDevices.map((d) => (
              <Pill key={d.code} tone="warning" dot>
                {t('dash.unsynced', { code: d.code })}
              </Pill>
            ))}
            <DateRangePicker compact />
          </>
        }
      />

      {error && <ErrorBox text={error} />}

      {/* Row 1: 4 KPI Cards */}
      <div className="grid flex-none grid-cols-2 gap-2.5 md:grid-cols-4">
        <KpiCard
          label={bi('Omzet', 'Revenue')}
          value={formatRupiah(data.omzet)}
          sub={
            data.deltaPct === null
              ? t('dash.kpi.noCompare')
              : `${data.deltaPct >= 0 ? '+' : '−'}${Math.abs(Math.round(data.deltaPct * 100))}% ${bi('dibanding sebelumnya', 'vs previous period')}`
          }
          tone={data.deltaPct === null ? undefined : data.deltaPct >= 0 ? 'up' : 'down'}
        />
        <KpiCard label={bi('Transaksi', 'Transactions')} value={data.trxCount.toLocaleString(locale)} sub={bi('Pesanan lunas', 'Paid orders')} />
        <KpiCard label={bi('Total produk terjual', 'Total items sold')} value={totalProductsSold.toLocaleString(locale)} sub={bi('Item terjual', 'Items sold')} />
        <KpiCard
          label={bi('Item custom', 'Custom items')}
          value={`${(data.customShare * 100).toLocaleString(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`}
          sub={formatRupiah(data.customAmount)}
        />
      </div>

      {/* Row 2: Tren & Menu Terlaris (mengisi sisa ruang secara proporsional persis mockup) */}
      <div className="grid min-h-[160px] flex-1 grid-cols-1 gap-2.5 md:grid-cols-2 lg:min-h-[210px] lg:gap-3">
        <Card className="flex min-h-[160px] flex-col px-3.5 py-2.5 md:min-h-0 lg:p-4">
          <div className="flex flex-none items-baseline justify-between gap-2">
            <CardTitle className="text-[13px] lg:text-base">{bi('Tren', 'Trend')}</CardTitle>
            <span className="text-[11px] text-ink-muted">{trendChart.unit}</span>
          </div>
          <div className="mt-2 flex min-h-0 flex-1 items-stretch justify-between gap-2">
            {trendChart.bars.map((b) => {
              const pct = b.value > 0 ? Math.max(12, Math.round((b.value / trendChart.maxVal) * 100)) : 0
              return (
                <div key={b.label} className="flex min-w-0 flex-1 flex-col items-center gap-1">
                  {/* Track vertikal khusus batang + angka menempel tepat di atas puncak batang */}
                  <div className="flex min-h-0 w-full flex-1 flex-col items-center justify-end gap-1">
                    {b.value > 0 && (
                      <span className="flex-none text-[10px] leading-none font-bold text-ink-muted">
                        {b.valueLabel}
                      </span>
                    )}
                    <div
                      className="w-full rounded-t-[6px] bg-brand transition-all"
                      style={{
                        height: b.value > 0 ? `calc(${pct}% - 14px)` : '4px',
                        minHeight: b.value > 0 ? '8px' : '4px',
                      }}
                    />
                  </div>
                  <span className="w-full flex-none truncate text-center text-[10.5px] leading-none font-semibold text-ink-muted">
                    {b.label}
                  </span>
                </div>
              )
            })}
          </div>
        </Card>

        <Card className="flex min-h-[160px] flex-col px-3.5 py-2.5 md:min-h-0 lg:p-4">
          <div className="mb-2 flex flex-none items-baseline justify-between gap-2">
            <CardTitle className="text-[13px] lg:text-base">{t('dash.top')}</CardTitle>
            <span className="text-[11px] text-ink-muted">{bi('porsi terjual', 'qty sold')}</span>
          </div>
          {data.topItems.length === 0 ? (
            <div className="m-auto text-xs text-ink-muted">{t('dash.top.empty')}</div>
          ) : (
            <div className="scroll-touch flex min-h-0 flex-1 flex-col justify-between gap-1.5 overflow-y-auto text-xs">
              {data.topItems.slice(0, 4).map((it) => (
                <div key={it.name} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 leading-tight font-bold text-ink">
                    <span className="truncate">{it.name}</span>
                    <span className="flex-none">{it.qty.toLocaleString(locale)}x</span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-sunken">
                    <div
                      className={cn('h-full rounded-full', it.isCustom ? 'bg-brand' : 'bg-core')}
                      style={{ width: `${Math.max(4, Math.round((it.qty / topMax) * 100))}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Row 3: Metode Bayar & Wawasan */}
      <div className="grid flex-none grid-cols-1 gap-2.5 md:grid-cols-2 lg:gap-3">
        <Card className="flex flex-col px-3.5 py-2.5 lg:p-4">
          <CardTitle className="mb-1.5 text-[13px] lg:text-base">
            {bi('Metode bayar & Kanal ojol', 'Payment methods & Delivery')}
          </CardTitle>
          {paymentTotal === 0 ? (
            <p className="m-0 py-2 text-xs text-ink-muted">{t('dash.pay.empty')}</p>
          ) : (
            <div className="divide-y divide-line-soft text-xs">
              {[...data.payments]
                .sort((a, b) => b.amount - a.amount)
                .map((p) => (
                  <div key={p.method} className="flex items-center justify-between py-1.5">
                    <span className="text-ink-soft">{t(`pay.${p.method}`)}</span>
                    <span className="font-bold text-ink">
                      {formatRupiah(p.amount)} ({Math.round((p.amount / paymentTotal) * 100)}%)
                    </span>
                  </div>
                ))}
              {data.channels.length > 0 && (
                <div className="flex items-center justify-between pt-1.5 text-[11px] text-ink-muted">
                  <span>{bi('Kanal ojol', 'Delivery apps')}</span>
                  <span className="font-semibold text-ink">
                    {data.channels.map((ch) => `${channelLabel[ch.channel]} (${ch.count})`).join(' · ')}
                  </span>
                </div>
              )}
            </div>
          )}
        </Card>

        <Card className="flex flex-col px-3.5 py-2.5 lg:p-4">
          <CardTitle className="mb-1 text-[13px] lg:mb-1.5 lg:text-base">{bi('Wawasan', 'Insights')}</CardTitle>
          <div className="divide-y divide-line-soft text-xs">
            <InsightRow label={bi('Rata-rata penjualan per hari', 'Average daily sales')} value={formatRupiah(insights.avgPerDay)} />
            <InsightRow label={bi('Rata-rata nilai penjualan per transaksi', 'Average order value')} value={formatRupiah(insights.avgPerTrx)} />
            <InsightRow label={bi('Hari paling ramai', 'Busiest day')} value={insights.busiestDay} />
            <InsightRow label={bi('Jam paling ramai', 'Busiest hour')} value={insights.busiestHour} last />
          </div>
        </Card>
      </div>
    </div>
  )
}

function KpiCard({ label, value, sub, tone }: { label: string; value: string; sub: string; tone?: 'up' | 'down' }) {
  return (
    <Card className="flex flex-col gap-0.5 px-3.5 py-2 lg:px-4 lg:py-3">
      <span className="text-[11px] font-semibold text-ink-muted lg:text-xs">{label}</span>
      <span className="text-[17px] leading-tight font-extrabold tracking-tight text-ink lg:text-xl">{value}</span>
      <span
        className={cn(
          'truncate text-[10.5px] lg:text-[11px]',
          tone === 'up' ? 'font-bold text-success' : tone === 'down' ? 'font-bold text-danger' : 'text-ink-muted',
        )}
      >
        {sub}
      </span>
    </Card>
  )
}

function InsightRow({ label, value, last }: { label: string; value: string; last?: boolean }) {
  return (
    <div className={cn('flex items-center justify-between gap-3', last ? 'pt-1.5 pb-0.5' : 'py-1.5')}>
      <span className="truncate text-ink-soft">{label}</span>
      <span className="font-bold whitespace-nowrap text-ink">{value}</span>
    </div>
  )
}

function buildAdaptiveTrend(
  orders: PaidOrder[],
  dailyFallback: DashboardSummary['daily'],
  from: string,
  to: string,
  days: number,
  lang: 'id' | 'en',
): { unit: string; bars: Array<{ label: string; value: number; valueLabel: string }>; maxVal: number } {
  const isEn = lang === 'en'
  const dayNames = isEn ? DAY_NAMES_EN : DAY_NAMES_ID
  const monthNames = isEn ? MONTHS_SHORT_EN : MONTHS_SHORT_ID
  const loc = isEn ? 'en-GB' : 'id-ID'

  // 1 hari -> blok per 2 jam (08-10 s/d 20-22)
  if (days === 1) {
    const blocks: Array<[string, number, number]> = [
      ['08-10', 0, 10],
      ['10-12', 10, 12],
      ['12-14', 12, 14],
      ['14-16', 14, 16],
      ['16-18', 16, 18],
      ['18-20', 18, 20],
      ['20-22', 20, 24],
    ]
    const bars = blocks.map(([label, startH, endH]) => {
      const sum = orders
        .filter((o) => {
          const h = new Date(o.paidAt).getHours()
          return h >= startH && h < endH
        })
        .reduce((s, o) => s + netRevenue(o), 0)
      const val = Math.round(sum / 1000)
      return { label, value: val, valueLabel: `${val.toLocaleString(loc)}` }
    })
    return { unit: isEn ? 'every 2h · thousand Rp' : 'per 2 jam · ribuan Rp', bars, maxVal: Math.max(1, ...bars.map((b) => b.value)) }
  }

  // <= 14 hari -> harian (maks 7 batang terakhir agar bersih di tablet)
  if (days <= 14) {
    const endDate = parseIsoLocal(to)
    const count = Math.min(days, 7)
    const bars: Array<{ label: string; value: number; valueLabel: string }> = []
    for (let i = count - 1; i >= 0; i--) {
      const d = addDaysLocal(endDate, -i)
      const key = isoDate(d)
      const fromOrders = orders.filter((o) => isoDate(new Date(o.paidAt)) === key).reduce((s, o) => s + netRevenue(o), 0)
      const fromDaily = dailyFallback.find((x) => x.date === key)?.omzet ?? 0
      const sum = Math.max(fromOrders, fromDaily)
      const val = Math.round(sum / 1000)
      bars.push({
        label: dayNames[d.getDay()].slice(0, 3),
        value: val,
        valueLabel: `${val.toLocaleString(loc)}`,
      })
    }
    return { unit: isEn ? 'daily · thousand Rp' : 'harian · ribuan Rp', bars, maxVal: Math.max(1, ...bars.map((b) => b.value)) }
  }

  // <= 65 hari -> mingguan (4–5 minggu)
  if (days <= 65) {
    const start = parseIsoLocal(from)
    const bucketCount = Math.min(6, Math.max(4, Math.ceil(days / 7)))
    const bucketDays = Math.ceil(days / bucketCount)
    const bars = Array.from({ length: bucketCount }, (_, idx) => {
      const bStart = isoDate(addDaysLocal(start, idx * bucketDays))
      const bEnd = isoDate(addDaysLocal(start, (idx + 1) * bucketDays - 1))
      const sum = orders
        .filter((o) => {
          const k = isoDate(new Date(o.paidAt))
          return k >= bStart && k <= bEnd
        })
        .reduce((s, o) => s + netRevenue(o), 0)
      const val = Math.round(sum / 1000)
      return { label: `${isEn ? 'Wk' : 'Mgg'} ${idx + 1}`, value: val, valueLabel: `${val.toLocaleString(loc)}` }
    })
    return { unit: isEn ? 'weekly · thousand Rp' : 'mingguan · ribuan Rp', bars, maxVal: Math.max(1, ...bars.map((b) => b.value)) }
  }

  // > 65 hari -> bulanan (6 bulan terakhir dalam rentang)
  const endD = parseIsoLocal(to)
  const bars = Array.from({ length: 6 }, (_, idx) => {
    const d = new Date(endD.getFullYear(), endD.getMonth() - (5 - idx), 1)
    const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
    const sum = orders
      .filter((o) => isoDate(new Date(o.paidAt)).startsWith(ym))
      .reduce((s, o) => s + netRevenue(o), 0)
    const val = Math.round(sum / 1000)
    return { label: monthNames[d.getMonth()], value: val, valueLabel: `${val.toLocaleString(loc)}` }
  })
  return { unit: isEn ? 'monthly · thousand Rp' : 'bulanan · ribuan Rp', bars, maxVal: Math.max(1, ...bars.map((b) => b.value)) }
}
