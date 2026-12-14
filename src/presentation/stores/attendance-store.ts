import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import type { Role } from '@/domain/entities/employee'
import { isoDate } from '@/core/lib/date'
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
          date: isoDate(now),
          employeeId: emp.id,
          employeeName: emp.name,
          role: emp.role,
          clockIn: formatHms(now),
          clockOut: null,
          clockInAt: now.getTime(),
          clockOutAt: null,
        }
        set((s) => ({ records: [rec, ...s.records] }))
        return rec
      },
      clockOut: (employeeId) => {
        const now = new Date()
        const today = isoDate(now)
        const active = get().records.find((r) => r.employeeId === employeeId && r.date === today && !r.clockOut)
        if (!active) return null
        const outTime = formatHms(now)
        const updated: AttendanceRecord = {
          ...active,
          clockOut: outTime,
          clockOutAt: now.getTime(),
        }
        set((s) => ({ records: s.records.map((r) => (r.id === active.id ? updated : r)) }))
        return updated
      },
    }),
    { name: 'laris.attendance', storage: createJSONStorage(() => localStorage) },
  ),
)

export function todayAttendanceOf(records: AttendanceRecord[], employeeId: string): AttendanceRecord | null {
  const today = isoDate(new Date())
  return records.find((r) => r.employeeId === employeeId && r.date === today) ?? null
}
