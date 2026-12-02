import { describe, expect, it } from 'vitest'
import { summarize } from './dashboard'
import type { PaidOrder } from '../entities/order'

const order = (total: number, tax: number): PaidOrder => ({
  id: String(total), number: 'n', deviceId: 'd', shiftId: 's', employeeId: 'e', employeeName: 'Rina', orderType: 'dine_in', channel: null, table: null,
  taxIncluded: false, createdAt: '2026-11-30T10:00:00+07:00', paidAt: '2026-11-30T10:00:00+07:00', syncStatus: 'local',
  subtotal: total - tax, discount: 0, itemDiscount: 0, serviceCharge: 0, tax, rounding: 0, total, lines: [],
  payments: [{ id: 'p', method: 'cash', amount: total, received: total, change: 0, reference: null }],
})

describe('summarize', () => {
  it('omzet tidak termasuk pajak', () => {
    const s = summarize([order(110000, 10000), order(55000, 5000)], '2026-11-30', '2026-11-30')
    expect(s.omzet).toBe(150000)
    expect(s.daily[0].omzet).toBe(150000)
    expect(s.avgTicket).toBe(75000)
  })
})
