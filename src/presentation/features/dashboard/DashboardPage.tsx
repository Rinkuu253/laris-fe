import { useEffect, useState } from 'react'
import { Card, CardTitle, InsetCard, Pill, Segmented } from '../../components/ui'
import { container } from '@/di/container'
import type { DashboardSummary } from '@/domain/entities/dashboard'
import { channelLabel } from '@/domain/entities/order'
import { formatRupiah } from '@/core/lib/money'
import { isoDate, longDate } from '@/core/lib/date'
import { errorMessage } from '@/core/lib/result'
import { ErrorBox } from '../auth/LoginPage'
import { cn } from '@/core/lib/cn'
import { useLocale, useT, type TFunction } from '../../i18n/useT'

type Period = 'today' | 'week' | 'month'

const range = (p: Period) => {
  const to = new Date()
  const from = new Date()
  from.setDate(to.getDate() - (p === 'today' ? 0 : p === 'week' ? 6 : 29))
  return { from: isoDate(from), to: isoDate(to) }
}

/** Dashboard penjualan v1: satu layar, angka hari ini dulu, lalu penjelasannya. */
export function DashboardPage() {
  const t = useT()
  const locale = useLocale()
  const periods = [
    { value: 'today', label: t('dash.period.today') },
    { value: 'week', label: t('dash.period.week') },
    { value: 'month', label: t('dash.period.month') },
  ] as const
  const [period, setPeriod] = useState<Period>('today')
  const [data, setData] = useState<DashboardSummary | null>(null)
  const [trend, setTrend] = useState<DashboardSummary['daily']>([])
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    const { from, to } = range(period)
    const week = range('week')
    Promise.all([container().admin.dashboard(from, to), container().admin.dashboard(week.from, week.to)])
      .then(([d, w]) => {
        if (!alive) return
        setError(null)
        setData(d)
        setTrend(w.daily)
      })
      .catch((e) => alive && setError(errorMessage(e)))
    return () => {
      alive = false
    }
  }, [period])

  return (
    <div className="mx-auto flex max-w-[1200px] flex-col gap-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <span className="text-sm text-ink-muted">{longDate(new Date(), locale)}</span>
          <h1 className="m-0 text-[28px] font-extrabold tracking-tight">{t('dash.title')}</h1>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {data?.unsyncedDevices.map((d) => (
            <Pill key={d.code} tone="warning" dot>
              {t('dash.unsynced', { code: d.code })}
            </Pill>
          ))}
          <Segmented label={t('dash.period')} value={period} options={periods} onChange={setPeriod} size="sm" />
        </div>
      </header>

      {error && <ErrorBox text={error} />}
      {!data && !error && <p className="text-ink-muted">{t('common.loading')}</p>}
      {data && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Kpi
              label={t('dash.kpi.omzet')}
              value={formatRupiah(data.omzet)}
              sub={data.deltaPct === null ? t('dash.kpi.noCompare') : t('dash.kpi.delta', { delta: `${data.deltaPct >= 0 ? '+' : '−'}${Math.abs(Math.round(data.deltaPct * 100))}` })}
              tone={data.deltaPct === null ? undefined : data.deltaPct >= 0 ? 'up' : 'down'}
            />
            <Kpi label={t('dash.kpi.trx')} value={data.trxCount.toLocaleString(locale)} sub={t('dash.kpi.trxSub')} />
            <Kpi label={t('dash.kpi.avg')} value={formatRupiah(data.avgTicket)} sub={t('dash.kpi.avgSub')} />
            <Kpi label={t('dash.kpi.custom')} value={`${(data.customShare * 100).toLocaleString(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`} sub={t('dash.kpi.customSub', { amount: formatRupiah(data.customAmount) })} />
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <PanelTitle title={t('dash.trend')} sub={t('dash.trend.unit')} />
              <TrendChart daily={trend} t={t} locale={locale} />
            </Card>
            <Card>
              <PanelTitle title={t('dash.top')} sub={t('dash.top.unit')} />
              <TopItems items={data.topItems} t={t} />
              <p className="m-0 mt-3 text-[13px] text-ink-muted">{t('dash.top.note')}</p>
            </Card>
            <Card>
              <PanelTitle title={t('dash.heat')} sub={t('dash.heat.unit')} />
              <Heatmap cells={data.heatmap} t={t} locale={locale} />
            </Card>
            <Card className="flex flex-col gap-6">
              <div>
                <PanelTitle title={t('dash.pay')} />
                <Payments items={data.payments} t={t} />
              </div>
              <div>
                <PanelTitle title={t('dash.ojol')} sub={t('dash.ojol.unit')} />
                <Channels items={data.channels} total={data.omzet} t={t} />
              </div>
            </Card>
          </div>

          <Card>
            <CardTitle className="mb-3">{t('dash.review')}</CardTitle>
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
              <InsetCard>
                <strong className="block">{t('dash.review.custom', { count: data.review.customCount })}</strong>
                <span className="text-sm text-ink-soft">{formatRupiah(data.review.customAmount)}</span>
              </InsetCard>
              <InsetCard>
                <strong className="block">{t('dash.review.price', { count: data.review.priceChangedCount })}</strong>
                <span className="text-sm text-ink-soft">{t('dash.review.priceDiff', { amount: formatRupiah(data.review.priceChangedDiff) })}</span>
              </InsetCard>
              <InsetCard>
                <strong className="block">{t('dash.review.void', { count: data.review.voidCount })}</strong>
                <span className="text-sm text-ink-soft">{formatRupiah(data.review.voidAmount)}</span>
              </InsetCard>
              <InsetCard>
                <strong className="block">{t('dash.review.discount')} {formatRupiah(data.review.discountTotal ?? 0)}</strong>
                <span className="text-sm text-ink-soft">{t('dash.review.discountHint')}</span>
              </InsetCard>
            </div>
          </Card>
        </>
      )}
    </div>
  )
}

function Kpi({ label, value, sub, tone }: { label: string; value: string; sub: string; tone?: 'up' | 'down' }) {
  return (
    <Card className="flex flex-col gap-1.5 p-5">
      <span className="text-sm font-semibold text-ink-muted">{label}</span>
      <span className="text-[24px] font-extrabold tracking-tight md:text-[28px]">{value}</span>
      <span className={cn('text-[13px]', tone === 'up' ? 'font-semibold text-success' : tone === 'down' ? 'font-semibold text-danger' : 'text-ink-muted')}>{sub}</span>
    </Card>
  )
}

function PanelTitle({ title, sub }: { title: string; sub?: string }) {
  return (
    <div className="mb-4 flex items-baseline justify-between gap-2">
      <CardTitle>{title}</CardTitle>
      {sub && <span className="text-[13px] text-ink-muted">{sub}</span>}
    </div>
  )
}

function TrendChart({ daily, t, locale }: { daily: DashboardSummary['daily']; t: TFunction; locale: string }) {
  const days: { date: string; omzet: number }[] = []
  for (let i = 6; i >= 0; i--) {
    const d = new Date()
    d.setDate(d.getDate() - i)
    const key = isoDate(d)
    days.push({ date: key, omzet: daily.find((x) => x.date === key)?.omzet ?? 0 })
  }
  const max = Math.max(1, ...days.map((d) => d.omzet))
  const label = (iso: string) => new Intl.DateTimeFormat(locale, { weekday: 'short' }).format(new Date(iso))
  return (
    <div className="flex h-48 items-end gap-2" role="img" aria-label={t('dash.trend.aria', { list: days.map((d) => `${label(d.date)} ${formatRupiah(d.omzet)}`).join(', ') })}>
      {days.map((d, i) => (
        <div key={d.date} className="flex h-full flex-1 flex-col items-center justify-end gap-1.5">
          <span className="text-[11px] font-semibold text-ink-muted">{d.omzet ? `${Math.round(d.omzet / 1000)}${t('dash.thousand')}` : ''}</span>
          <div className={cn('w-full rounded-t-[6px]', i === 6 ? 'bg-brand' : 'bg-brand-soft')} style={{ height: `${Math.max(2, (d.omzet / max) * 100)}%` }} />
          <span className="text-xs text-ink-muted">{label(d.date)}</span>
        </div>
      ))}
    </div>
  )
}

function TopItems({ items, t }: { items: DashboardSummary['topItems']; t: TFunction }) {
  if (!items.length) return <p className="m-0 text-sm text-ink-muted">{t('dash.top.empty')}</p>
  const max = Math.max(...items.map((i) => i.qty))
  return (
    <ol className="m-0 flex list-none flex-col gap-2.5 p-0">
      {items.slice(0, 8).map((t) => (
        <li key={t.name} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)_36px] items-center gap-3 text-sm">
          <span className={cn('truncate font-semibold', t.isCustom && 'text-brand')}>{t.name}</span>
          <span className="h-2.5 rounded-full bg-sunken">
            <span className={cn('block h-full rounded-full', t.isCustom ? 'bg-core' : 'bg-brand')} style={{ width: `${(t.qty / max) * 100}%` }} />
          </span>
          <span className="text-right font-bold">{t.qty}</span>
        </li>
      ))}
    </ol>
  )
}

const hours = Array.from({ length: 16 }, (_, i) => i + 8)

function Heatmap({ cells, t, locale }: { cells: DashboardSummary['heatmap']; t: TFunction; locale: string }) {
  // 2023-01-01 adalah hari Minggu (dow 0).
  const dowLabel = Array.from({ length: 7 }, (_, i) => new Intl.DateTimeFormat(locale, { weekday: 'short' }).format(new Date(2023, 0, 1 + i)))
  const max = Math.max(0.01, ...cells.map((c) => c.count))
  const get = (dow: number, h: number) => cells.find((c) => c.dow === dow && c.hour === h)?.count ?? 0
  const order = [1, 2, 3, 4, 5, 6, 0]
  const peak = cells.reduce<(typeof cells)[number] | null>((a, c) => (!a || c.count > a.count ? c : a), null)
  return (
    <div className="flex flex-col gap-2">
      <div className="overflow-x-auto">
        <table className="border-separate border-spacing-[3px] text-[11px]" aria-label={t('dash.heat.aria')}>
          <thead>
            <tr>
              <th />
              {hours.map((h) => (
                <th key={h} className="font-semibold text-ink-muted">
                  {h % 2 === 0 ? String(h).padStart(2, '0') : ''}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {order.map((d) => (
              <tr key={d}>
                <th className="pr-1 text-left font-semibold text-ink-muted">{dowLabel[d]}</th>
                {hours.map((h) => {
                  const v = get(d, h)
                  return <td key={h} title={t('dash.heat.cell', { day: dowLabel[d], hour: h, count: v.toFixed(1) })} className="size-5 rounded-[4px]" style={{ background: v ? `rgba(47,94,162,${0.12 + (v / max) * 0.88})` : 'var(--color-sunken)' }} />
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="m-0 text-[13px] text-ink-muted">{peak ? t('dash.heat.peak', { day: dowLabel[peak.dow], hour: String(peak.hour).padStart(2, '0') }) : t('dash.heat.empty')}</p>
    </div>
  )
}

function Channels({ items, total, t }: { items: DashboardSummary['channels']; total: number; t: TFunction }) {
  if (!items.length) return <p className="m-0 text-sm text-ink-muted">{t('dash.ojol.empty')}</p>
  const sum = items.reduce((s, i) => s + i.amount, 0)
  return (
    <ul className="m-0 flex list-none flex-col gap-2 p-0 text-sm">
      {[...items].sort((a, b) => b.amount - a.amount).map((c) => (
        <li key={c.channel} className="flex items-center justify-between gap-3">
          <span className="font-semibold">{channelLabel[c.channel]}</span>
          <span className="text-ink-soft">
            {formatRupiah(c.amount)} · {t('dash.ojol.orders', { count: c.count })}
          </span>
        </li>
      ))}
      <li className="flex justify-between gap-3 border-t border-line-soft pt-2 text-ink-muted">
        <span>{t('dash.ojol.share')}</span>
        <span className="font-semibold text-ink">{total ? Math.round((sum / total) * 100) : 0}%</span>
      </li>
    </ul>
  )
}

function Payments({ items, t }: { items: DashboardSummary['payments']; t: TFunction }) {
  const total = items.reduce((s, i) => s + i.amount, 0)
  if (!total) return <p className="m-0 text-sm text-ink-muted">{t('dash.pay.empty')}</p>
  const colors: Record<string, string> = { qris: 'bg-brand', cash: 'bg-[#8FB0E8]', edc: 'bg-core', ojol: 'bg-[#0F6B4F]' }
  const sorted = [...items].sort((a, b) => b.amount - a.amount)
  return (
    <div className="flex flex-col gap-4">
      <div className="flex h-4 overflow-hidden rounded-full bg-sunken" aria-hidden="true">
        {sorted.map((p) => (
          <span key={p.method} className={colors[p.method]} style={{ width: `${(p.amount / total) * 100}%` }} />
        ))}
      </div>
      <ul className="m-0 flex list-none flex-col gap-2 p-0 text-sm">
        {sorted.map((p) => (
          <li key={p.method} className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-2 font-semibold">
              <span className={cn('size-3 rounded-[3px]', colors[p.method])} aria-hidden="true" />
              {t(`pay.${p.method}`)} {Math.round((p.amount / total) * 100)}%
            </span>
            <span className="text-ink-soft">
              {formatRupiah(p.amount)} · {t('dash.pay.trx', { count: p.count })}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}
