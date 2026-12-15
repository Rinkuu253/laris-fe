import { useEffect, useState } from 'react'
import { Icon } from './Icon'
import { cn } from '@/core/lib/cn'
import { isoDate } from '@/core/lib/date'
import { useBilingual } from '../../i18n/useT'
import {
  DATE_PRESETS,
  addDaysLocal,
  computePresetDates,
  formatMdy,
  parseIsoLocal,
  useReportDateStore,
  type DatePreset,
} from '../../stores/report-date-store'

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const YEARS = [2024, 2025, 2026, 2027, 2028]

function getIsoWeek(date: Date): number {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()))
  const dayNum = d.getUTCDay() || 7
  d.setUTCDate(d.getUTCDate() + 4 - dayNum)
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1))
  return Math.ceil(((d.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7)
}

interface DraftState {
  from: string
  to: string
  preset: DatePreset
  pickingEnd: boolean
  leftYear: number
  leftMonth: number
  rightYear: number
  rightMonth: number
}

function makeDraft(from: string, to: string, preset: DatePreset): DraftState {
  const s = parseIsoLocal(from)
  const leftYear = s.getFullYear()
  const leftMonth = s.getMonth()
  const rightMonth = leftMonth === 11 ? 0 : leftMonth + 1
  const rightYear = leftMonth === 11 ? leftYear + 1 : leftYear
  return { from, to, preset, pickingEnd: false, leftYear, leftMonth, rightYear, rightMonth }
}

/**
 * Pemilih rentang tanggal 2 bulan + preset cepat ala QASIR Web untuk semua halaman Laporan.
 * Tersinkron otomatis lewat useReportDateStore.
 */
export function DateRangePicker({ compact = false }: { compact?: boolean }) {
  const bi = useBilingual()
  const { from, to, preset, setRange } = useReportDateStore()
  const presetLabel = (p: DatePreset) => {
    switch (p) {
      case 'Hari Ini':
        return bi('Hari Ini', 'Today')
      case 'Kemarin':
        return bi('Kemarin', 'Yesterday')
      case '1 Minggu':
        return bi('1 Minggu', '1 Week')
      case '1 Bulan':
        return bi('1 Bulan', '1 Month')
      case '2 Bulan':
        return bi('2 Bulan', '2 Months')
      case '3 Bulan':
        return bi('3 Bulan', '3 Months')
      case '1 Tahun':
        return bi('1 Tahun', '1 Year')
      default:
        return bi('Rentang Kustom', 'Custom Range')
    }
  }
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState<DraftState>(() => makeDraft(from, to, preset))

  const handleOpen = () => {
    setDraft(makeDraft(from, to, preset))
    setOpen(true)
  }

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  const pickPreset = (p: DatePreset) => {
    if (p === 'Custom Range') {
      setDraft((d) => ({ ...d, preset: p, pickingEnd: false }))
      return
    }
    const next = computePresetDates(p)
    setDraft(makeDraft(next.from, next.to, p))
  }

  const pickDay = (iso: string) => {
    setDraft((d) => {
      if (!d.pickingEnd) {
        return { ...d, from: iso, to: iso, preset: 'Custom Range', pickingEnd: true }
      }
      if (iso < d.from) {
        return { ...d, from: iso, to: d.from, preset: 'Custom Range', pickingEnd: false }
      }
      return { ...d, to: iso, preset: 'Custom Range', pickingEnd: false }
    })
  }

  const shiftMonth = (side: 'left' | 'right', delta: number) => {
    setDraft((d) => {
      if (side === 'left') {
        const nxt = new Date(d.leftYear, d.leftMonth + delta, 1)
        return { ...d, leftYear: nxt.getFullYear(), leftMonth: nxt.getMonth() }
      }
      const nxt = new Date(d.rightYear, d.rightMonth + delta, 1)
      return { ...d, rightYear: nxt.getFullYear(), rightMonth: nxt.getMonth() }
    })
  }

  const apply = () => {
    setRange(draft.from, draft.to, draft.preset)
    setOpen(false)
  }

  return (
    <>
      <button
        type="button"
        onClick={handleOpen}
        className={cn(
          'inline-flex cursor-pointer items-center gap-2 rounded-control border border-line bg-card text-xs font-semibold text-ink transition hover:border-brand hover:bg-brand-soft/40 whitespace-nowrap',
          compact ? 'h-9 px-3' : 'h-10 px-3.5',
        )}
      >
        <Icon name="calendar" size={15} className="flex-none text-ink-muted" />
        <span>
          {formatMdy(from)} - {formatMdy(to)}
        </span>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#17142B]/55 p-3 md:p-6"
          onClick={(e) => {
            if (e.target === e.currentTarget) setOpen(false)
          }}
        >
          <div className="flex max-h-[92dvh] w-full max-w-[780px] flex-col overflow-hidden rounded-[18px] border border-line bg-card shadow-2xl md:flex-row">
            {/* Left Preset Sidebar */}
            <div className="flex flex-none flex-col justify-between gap-3 border-b border-line-soft bg-card p-3.5 md:w-[176px] md:border-r md:border-b-0">
              <div className="grid grid-cols-2 gap-1.5 md:grid-cols-1">
                {DATE_PRESETS.map((p) => {
                  const active = draft.preset === p
                  return (
                    <button
                      key={p}
                      type="button"
                      onClick={() => pickPreset(p)}
                      className={cn(
                        'h-8 w-full cursor-pointer rounded-[8px] border-0 px-3 text-left text-xs font-bold transition',
                        active
                          ? 'bg-brand text-white'
                          : 'bg-page text-brand hover:bg-brand-soft',
                      )}
                    >
                      {presetLabel(p)}
                    </button>
                  )
                })}
              </div>
              <div className="flex items-center gap-2 border-t border-line-soft pt-2.5">
                <button
                  type="button"
                  onClick={apply}
                  className="h-9 flex-1 cursor-pointer rounded-[8px] border-0 bg-brand text-xs font-extrabold text-white hover:bg-brand-hover"
                >
                  {bi('Terapkan', 'Apply')}
                </button>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="h-9 flex-1 cursor-pointer rounded-[8px] border border-line bg-card text-xs font-bold text-ink hover:bg-page"
                >
                  {bi('Batal', 'Cancel')}
                </button>
              </div>
            </div>

            {/* Right Dual-Month Calendar */}
            <div className="scroll-touch flex min-w-0 flex-1 flex-col gap-4 overflow-y-auto p-4 md:flex-row">
              <MonthCalendar
                side="left"
                year={draft.leftYear}
                month={draft.leftMonth}
                from={draft.from}
                to={draft.to}
                displayValue={formatMdy(draft.from)}
                onPickDay={pickDay}
                onShift={(delta) => shiftMonth('left', delta)}
                onChangeMonth={(m) => setDraft((d) => ({ ...d, leftMonth: m }))}
                onChangeYear={(y) => setDraft((d) => ({ ...d, leftYear: y }))}
              />
              <div className="hidden w-px flex-none bg-line-soft md:block" />
              <MonthCalendar
                side="right"
                year={draft.rightYear}
                month={draft.rightMonth}
                from={draft.from}
                to={draft.to}
                displayValue={formatMdy(draft.to)}
                onPickDay={pickDay}
                onShift={(delta) => shiftMonth('right', delta)}
                onChangeMonth={(m) => setDraft((d) => ({ ...d, rightMonth: m }))}
                onChangeYear={(y) => setDraft((d) => ({ ...d, rightYear: y }))}
              />
            </div>
          </div>
        </div>
      )}
    </>
  )
}

function MonthCalendar({
  side,
  year,
  month,
  from,
  to,
  displayValue,
  onPickDay,
  onShift,
  onChangeMonth,
  onChangeYear,
}: {
  side: 'left' | 'right'
  year: number
  month: number
  from: string
  to: string
  displayValue: string
  onPickDay: (iso: string) => void
  onShift: (delta: number) => void
  onChangeMonth: (m: number) => void
  onChangeYear: (y: number) => void
}) {
  const firstOfMonth = new Date(year, month, 1)
  const gridStart = addDaysLocal(firstOfMonth, -firstOfMonth.getDay())
  const weeks = Array.from({ length: 6 }, (_, r) => {
    const ws = addDaysLocal(gridStart, r * 7)
    return {
      wk: getIsoWeek(ws),
      days: Array.from({ length: 7 }, (_, c) => addDaysLocal(ws, c)),
    }
  })

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-2.5">
      <div className="flex h-9 items-center justify-between rounded-[9px] border border-line bg-card px-3 text-xs font-semibold text-ink">
        <span>{displayValue}</span>
        <Icon name="calendar" size={14} className="text-ink-muted" />
      </div>

      <div className="flex items-center justify-between gap-1.5">
        <button
          type="button"
          aria-label={`Bulan sebelumnya (${side})`}
          onClick={() => onShift(-1)}
          className="flex size-7 cursor-pointer items-center justify-center rounded-[7px] border-0 bg-transparent text-ink-soft hover:bg-sunken"
        >
          <Icon name="back" size={14} />
        </button>
        <div className="flex items-center gap-1.5">
          <select
            aria-label={`Pilih bulan (${side})`}
            value={month}
            onChange={(e) => onChangeMonth(Number(e.target.value))}
            className="h-7 cursor-pointer rounded-[7px] border border-line bg-card px-2 text-xs font-bold text-ink outline-none"
          >
            {MONTHS_SHORT.map((m, i) => (
              <option key={m} value={i}>
                {m}
              </option>
            ))}
          </select>
          <select
            aria-label={`Pilih tahun (${side})`}
            value={year}
            onChange={(e) => onChangeYear(Number(e.target.value))}
            className="h-7 cursor-pointer rounded-[7px] border border-line bg-card px-2 text-xs font-bold text-ink outline-none"
          >
            {YEARS.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </div>
        <button
          type="button"
          aria-label={`Bulan berikutnya (${side})`}
          onClick={() => onShift(1)}
          className="flex size-7 cursor-pointer items-center justify-center rounded-[7px] border-0 bg-transparent text-ink-soft hover:bg-sunken"
        >
          <Icon name="chevronRight" size={14} />
        </button>
      </div>

      <table className="w-full border-collapse">
        <thead>
          <tr className="text-[11px] font-extrabold text-ink">
            <th className="w-7 pb-1.5 text-center text-ink-muted">W</th>
            {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((d) => (
              <th key={d} className="pb-1.5 text-center">
                {d}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {weeks.map((row, ri) => (
            <tr key={ri}>
              <td className="h-7 w-7 text-center text-[11px] font-semibold text-ink-muted">{row.wk}</td>
              {row.days.map((day) => {
                const iso = isoDate(day)
                const inMonth = day.getMonth() === month
                const isStart = iso === from
                const isEnd = iso === to
                const inRange = iso > from && iso < to
                return (
                  <td key={iso} className="p-0">
                    <button
                      type="button"
                      onClick={() => onPickDay(iso)}
                      className={cn(
                        'mx-auto flex h-7 w-full cursor-pointer items-center justify-center border-0 text-xs font-semibold transition',
                        isStart || isEnd
                          ? cn(
                              'bg-brand font-extrabold text-white',
                              isStart && isEnd ? 'rounded-[6px]' : isStart ? 'rounded-l-[6px]' : 'rounded-r-[6px]',
                            )
                          : inRange && inMonth
                            ? 'bg-brand-soft text-ink'
                            : !inMonth
                              ? 'rounded-[6px] bg-transparent text-ink-muted/60 hover:bg-page'
                              : 'rounded-[6px] bg-transparent text-ink hover:bg-sunken',
                      )}
                    >
                      {day.getDate()}
                    </button>
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
