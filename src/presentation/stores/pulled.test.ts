import { beforeEach, describe, expect, it } from 'vitest'
import { useSavedOrdersStore, type SavedOrder } from './saved-orders-store'
import { useAttendanceStore, type AttendanceRecord } from './attendance-store'
import { businessDate } from '@/core/lib/date'
import { applyPulledExtras } from './pulled'
import type { PullResult } from '@/domain/entities/sync'

const saved = (id: string, savedAt = '2026-12-22T10:00:00+07:00'): SavedOrder => ({
  id, customerName: id, isMember: false, savedAt, lines: [], orderType: 'take_away', channel: null, table: null, orderDiscount: null, member: null,
})

describe('gabung hasil tarik', () => {
  beforeEach(() => {
    useSavedOrdersStore.setState({ orders: [] })
    useAttendanceStore.setState({ records: [] })
  })

  it('pesanan tersimpan: perubahan yang belum terkirim tidak ditimpa', () => {
    useSavedOrdersStore.setState({ orders: [saved('baru'), saved('ditutup-di-tempat-lain')] })
    useSavedOrdersStore.getState().merge(
      [{ ...saved('dari-hp-lain'), status: 'open' }, { ...saved('baru-saya-buka'), status: 'open' }],
      { full: true, unsentSaved: new Set(['baru']), unsentClosed: new Set(['baru-saya-buka']) },
    )
    expect(useSavedOrdersStore.getState().orders.map((o) => o.id).sort()).toEqual(['baru', 'dari-hp-lain'])
  })

  it('server lama tidak menghapus pesanan tersimpan yang belum diunggah', async () => {
    useSavedOrdersStore.setState({ orders: [saved('lama')] })
    await applyPulledExtras({ savedOrders: [] } as unknown as PullResult, null)
    expect(useSavedOrdersStore.getState().orders.map((o) => o.id)).toEqual(['lama'])
  })

  it('absensi: server menang untuk hari ini, riwayat dan antrean tetap', () => {
    const rec = (id: string, date: string, clockOut: string | null): AttendanceRecord => ({
      id, date, employeeId: 'e', employeeName: 'E', role: 'kasir', clockIn: '08:00:00', clockOut,
    })
    const today = businessDate()
    useAttendanceStore.setState({ records: [rec('lama', '2026-01-01', '17:00:00'), rec('ganda', today, null), rec('antre', today, null)] })
    useAttendanceStore.getState().merge(
      [{ id: 'server', employeeId: 'e', employeeName: 'E', role: 'kasir', businessDate: today, clockInAt: new Date().toISOString(), clockOutAt: null }],
      new Set(['antre']),
    )
    expect(useAttendanceStore.getState().records.map((r) => r.id).sort()).toEqual(['antre', 'lama', 'server'])
  })
})
