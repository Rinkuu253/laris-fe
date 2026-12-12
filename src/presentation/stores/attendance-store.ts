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
        }
        set((s) => ({ records: [rec, ...s.records] }))
        return rec
      },
      clockOut: (employeeId) => {
        const today = isoDate(new Date())
        const active = get().records.find((r) => r.employeeId === employeeId && r.date === today && !r.clockOut)
        if (!active) return null
        const outTime = formatHms(new Date())
        const updated: AttendanceRecord = { ...active, clockOut: outTime }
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
