import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import type { Role } from '@/domain/entities/employee'
import { businessDate, toLocalIso } from '@/core/lib/date'
import type { PulledAttendance } from '@/domain/entities/sync'
import { enqueue } from './enqueue'
import { uuidv7 } from '@/core/lib/id'

export interface AttendanceRecord {
  id: string
  date: string
  employeeId: string
  employeeName: string
  role: Role
  clockIn: string
  clockOut: string | null
  clockInAt?: number
  clockOutAt?: number | null
}

interface AttendanceState {
  records: AttendanceRecord[]
  clockIn: (emp: { id: string; name: string; role: Role }) => AttendanceRecord
  clockOut: (employeeId: string) => AttendanceRecord | null
  /** Samakan dengan server: absensi hari ini dan yang belum pulang, dari semua perangkat. */
  merge: (pulled: PulledAttendance[], unsent: Set<string>) => void
}

export const toClockInPayload = (r: AttendanceRecord) => ({ id: r.id, employeeId: r.employeeId, clockInAt: toLocalIso(new Date(r.clockInAt!)) })
export const toClockOutPayload = (r: AttendanceRecord) => ({ id: r.id, employeeId: r.employeeId, clockOutAt: toLocalIso(new Date(r.clockOutAt!)) })

export function fromPulledAttendance(p: PulledAttendance): AttendanceRecord {
  const inAt = new Date(p.clockInAt)
  const outAt = p.clockOutAt ? new Date(p.clockOutAt) : null
  return {
    id: p.id,
    date: p.businessDate,
    employeeId: p.employeeId,
    employeeName: p.employeeName,
    role: p.role,
    clockIn: formatHms(inAt),
    clockOut: outAt ? formatHms(outAt) : null,
    clockInAt: inAt.getTime(),
    clockOutAt: outAt?.getTime() ?? null,
  }
}

const formatHms = (d: Date) => {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`
}

function parseHmsToMs(dateStr: string, hms: string): number | null {
  const parts = hms.split(':').map(Number)
  if (parts.length < 2 || parts.some(Number.isNaN)) return null
  const [y, m, d] = dateStr.split('-').map(Number)
  if (!y || !m || !d) return null
  return new Date(y, m - 1, d, parts[0], parts[1], parts[2] ?? 0).getTime()
}

/** Hitung durasi kerja dalam detik untuk satu catatan absensi yang sudah absen pulang. */
export function attendanceDurationSec(rec: AttendanceRecord): number {
  if (!rec.clockOut) return 0
  const startMs = rec.clockInAt ?? parseHmsToMs(rec.date, rec.clockIn)
  const endMs = rec.clockOutAt ?? parseHmsToMs(rec.date, rec.clockOut)
  if (startMs === null || endMs === null) return 0
  return Math.max(0, Math.floor((endMs - startMs) / 1000))
}

/** Format durasi detik ke bentuk ringkas berbahasa Indonesia (mis. "9 jam 48 mnt"). */
export function formatDurationSec(totalSec: number): string {
  const sec = Math.max(0, Math.floor(totalSec))
  const h = Math.floor(sec / 3600)
  const m = Math.floor((sec % 3600) / 60)
  const s = sec % 60
  if (h > 0) return `${h} jam ${m} mnt`
  if (m > 0) return `${m} mnt ${s} dtk`
  return `${s} dtk`
}

/** Catatan absensi masuk/pulang karyawan di perangkat ini untuk bahan laporan absensi. */
export const useAttendanceStore = create<AttendanceState>()(
  persist(
    (set, get) => ({
      records: [],
      clockIn: (emp) => {
        const now = new Date()
        const rec: AttendanceRecord = {
          id: uuidv7(now.getTime()),
          date: businessDate(now),
          employeeId: emp.id,
          employeeName: emp.name,
          role: emp.role,
          clockIn: formatHms(now),
          clockOut: null,
          clockInAt: now.getTime(),
          clockOutAt: null,
        }
        set((s) => ({ records: [rec, ...s.records] }))
        enqueue('attendance.clock_in', rec.id, toClockInPayload(rec))
        return rec
      },
      clockOut: (employeeId) => {
        const now = new Date()
        const today = businessDate(now)
        const active = get().records.find((r) => r.employeeId === employeeId && r.date === today && !r.clockOut)
        if (!active) return null
        const outTime = formatHms(now)
        const updated: AttendanceRecord = {
          ...active,
          clockOut: outTime,
          clockOutAt: now.getTime(),
        }
        set((s) => ({ records: s.records.map((r) => (r.id === active.id ? updated : r)) }))
        enqueue('attendance.clock_out', updated.id, toClockOutPayload(updated))
        return updated
      },
      merge: (pulled, unsent) =>
        set((s) => {
          const today = businessDate()
          // Di dalam jendela server (hari ini atau masih terbuka), server yang benar.
          const byId = new Map(s.records.filter((r) => unsent.has(r.id) || (r.date !== today && r.clockOut)).map((r) => [r.id, r]))
          for (const p of pulled) if (!unsent.has(p.id)) byId.set(p.id, fromPulledAttendance(p))
          return { records: [...byId.values()].sort((a, b) => (b.clockInAt ?? 0) - (a.clockInAt ?? 0)) }
        }),
    }),
    { name: 'laris.attendance', storage: createJSONStorage(() => localStorage) },
  ),
)

export function todayAttendanceOf(records: AttendanceRecord[], employeeId: string): AttendanceRecord | null {
  const today = businessDate()
  return records.find((r) => r.employeeId === employeeId && r.date === today) ?? null
}
