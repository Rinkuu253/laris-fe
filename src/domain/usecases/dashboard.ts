import type { DashboardSummary } from '../entities/dashboard'
import type { Channel, PaidOrder, PaymentMethod } from '../entities/order'
import { isPriceChanged, lineDiscount, lineTotal } from './calculate-totals'
import { isoDate } from '@/core/lib/date'

/**
 * Hitung ringkasan dashboard dari baris transaksi (bukan angka jadi).
 * Dipakai mode demo dan sebagai cadangan offline; server memakai rumus yang sama.
 */
/** Omzet tidak termasuk pajak (keputusan Mat 2026-11-30): total dikurangi pajak, service tetap dihitung. */
export const netRevenue = (o: Pick<PaidOrder, 'total' | 'tax'>): number => o.total - o.tax

export function summarize(orders: PaidOrder[], from: string, to: string, previous: PaidOrder[] = []): DashboardSummary {
  const inRange = orders.filter((o) => {
    const d = isoDate(new Date(o.paidAt))
    return d >= from && d <= to
  })
  const omzet = inRange.reduce((s, o) => s + netRevenue(o), 0)
  const trxCount = inRange.length
  const prevOmzet = previous.reduce((s, o) => s + netRevenue(o), 0)

  const daily = new Map<string, number>()
  const hours = new Map<number, { omzet: number; count: number }>()
  let itemsSold = 0
  const items = new Map<string, { name: string; qty: number; omzet: number; isCustom: boolean }>()
  const heat = new Map<string, number>()
  const pays = new Map<PaymentMethod, { amount: number; count: number }>()
  const chans = new Map<Channel, { amount: number; count: number }>()
  let customAmount = 0
  let customCount = 0
  let priceChangedCount = 0
  let priceChangedDiff = 0
  let discountTotal = 0
  const days = new Set<string>()

  for (const o of inRange) {
    const d = new Date(o.paidAt)
    const key = isoDate(d)
    days.add(key)
    daily.set(key, (daily.get(key) ?? 0) + netRevenue(o))
    discountTotal += (o.discount ?? 0) + (o.pointsDiscount ?? 0)
    const hour = hours.get(d.getHours()) ?? { omzet: 0, count: 0 }
    hours.set(d.getHours(), { omzet: hour.omzet + netRevenue(o), count: hour.count + 1 })
    itemsSold += o.lines.reduce((s, l) => s + l.qty, 0)
    const hk = `${d.getDay()}:${d.getHours()}`
    heat.set(hk, (heat.get(hk) ?? 0) + 1)
    if (o.channel) {
      const cur = chans.get(o.channel) ?? { amount: 0, count: 0 }
      chans.set(o.channel, { amount: cur.amount + netRevenue(o), count: cur.count + 1 })
    }
    for (const p of o.payments) {
      const cur = pays.get(p.method) ?? { amount: 0, count: 0 }
      pays.set(p.method, { amount: cur.amount + p.amount, count: cur.count + 1 })
    }
    for (const l of o.lines) {
      const t = lineTotal(l)
      discountTotal += lineDiscount(l)
      const name = l.isCustom ? 'Item custom' : l.name
      const cur = items.get(name) ?? { name, qty: 0, omzet: 0, isCustom: l.isCustom }
      items.set(name, { ...cur, qty: cur.qty + l.qty, omzet: cur.omzet + t })
      if (l.isCustom) {
        customAmount += t
        customCount += l.qty
      }
      const customAddons = l.addons.filter((a) => a.isCustom)
      if (customAddons.length) {
        customAmount += customAddons.reduce((s, a) => s + a.price, 0) * l.qty
        customCount += customAddons.length
      }
      if (isPriceChanged(l)) {
        priceChangedCount += 1
        priceChangedDiff += (l.unitPrice - (l.menuPrice ?? l.unitPrice)) * l.qty
      }
    }
  }
  const weeks = Math.max(1, Math.ceil(days.size / 7))
  return {
    omzet,
    trxCount,
    avgTicket: trxCount ? Math.round(omzet / trxCount / 100) * 100 : 0,
    customAmount,
    customShare: omzet ? customAmount / omzet : 0,
    deltaPct: prevOmzet ? (omzet - prevOmzet) / prevOmzet : null,
    daily: [...daily.entries()].sort().map(([date, v]) => ({ date, omzet: v })),
    itemsSold,
    hourly: [...hours.entries()].sort((a, b) => a[0] - b[0]).map(([hour, v]) => ({ hour, ...v })),
    topItems: [...items.values()].sort((a, b) => b.qty - a.qty).slice(0, 10),
    heatmap: [...heat.entries()].map(([k, c]) => {
      const [dow, hour] = k.split(':').map(Number)
      return { dow, hour, count: c / weeks }
    }),
    payments: [...pays.entries()].map(([method, v]) => ({ method, ...v })),
    channels: [...chans.entries()].map(([channel, v]) => ({ channel, ...v })),
    review: { customCount, customAmount, priceChangedCount, priceChangedDiff, voidCount: 0, voidAmount: 0, discountTotal },
    unsyncedDevices: [],
  }
}
