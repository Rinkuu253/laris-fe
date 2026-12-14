import { create } from 'zustand'
import { isoDate } from '@/core/lib/date'

export type DatePreset =
  | 'Hari Ini'
  | 'Kemarin'
  | '1 Minggu'
  | '1 Bulan'
  | '2 Bulan'
  | '3 Bulan'
  | '1 Tahun'
  | 'Custom Range'

export const DATE_PRESETS: DatePreset[] = [
  'Hari Ini',
  'Kemarin',
  '1 Minggu',
  '1 Bulan',
  '2 Bulan',
  '3 Bulan',
  '1 Tahun',
  'Custom Range',
]

export function parseIsoLocal(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y || 2026, (m || 1) - 1, d || 1)
}

export function addDaysLocal(d: Date, days: number): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + days)
}

export function addMonthsLocal(d: Date, months: number): Date {
  return new Date(d.getFullYear(), d.getMonth() + months, d.getDate())
}

export function computePresetDates(preset: DatePreset, today = new Date()): { from: string; to: string } {
  const t = new Date(today.getFullYear(), today.getMonth(), today.getDate())
  if (preset === 'Hari Ini') return { from: isoDate(t), to: isoDate(t) }
  if (preset === 'Kemarin') {
    const y = addDaysLocal(t, -1)
    return { from: isoDate(y), to: isoDate(y) }
  }
  if (preset === '1 Minggu') return { from: isoDate(addDaysLocal(t, -6)), to: isoDate(t) }
  if (preset === '1 Bulan') return { from: isoDate(addMonthsLocal(t, -1)), to: isoDate(t) }
  if (preset === '2 Bulan') return { from: isoDate(addMonthsLocal(t, -2)), to: isoDate(t) }
  if (preset === '3 Bulan') return { from: isoDate(addMonthsLocal(t, -3)), to: isoDate(t) }
  if (preset === '1 Tahun') return { from: isoDate(new Date(t.getFullYear() - 1, t.getMonth(), t.getDate())), to: isoDate(t) }
  return { from: isoDate(addDaysLocal(t, -6)), to: isoDate(t) }
}

export function formatMdy(iso: string): string {
  const [y, m, d] = iso.split('-')
  return `${m}/${d}/${y}`
}

const MONTHS_ID_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']

export function formatRangeReadable(from: string, to: string): string {
  const fmt = (iso: string) => {
    const d = parseIsoLocal(iso)
    return `${String(d.getDate()).padStart(2, '0')} ${MONTHS_ID_SHORT[d.getMonth()]} ${d.getFullYear()}`
  }
  return from === to ? fmt(from) : `${fmt(from)} – ${fmt(to)}`
}

export function dayCountBetween(from: string, to: string): number {
  const s = parseIsoLocal(from).getTime()
  const e = parseIsoLocal(to).getTime()
  return Math.max(1, Math.round((e - s) / 86_400_000) + 1)
}

interface ReportDateState {
  from: string
  to: string
  preset: DatePreset
  setRange: (from: string, to: string, preset: DatePreset) => void
}

const initial = computePresetDates('1 Minggu')

/** Rentang tanggal bersama untuk seluruh halaman di bawah grup Laporan. */
export const useReportDateStore = create<ReportDateState>((set) => ({
  from: initial.from,
  to: initial.to,
  preset: '1 Minggu',
  setRange: (from, to, preset) => set({ from, to, preset }),
}))
