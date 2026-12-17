import { describe, expect, it, vi } from 'vitest'
import { AppError } from '@/core/lib/result'
import type { EmployeeSession } from '../entities/employee-session'
import { endedMessage } from '../entities/employee-session'
import type { EmployeeSessionGateway } from '../repositories'
import { claimEmployeeSession, reconcileOfflineClaim } from './employee-session'

const session = (over: Partial<EmployeeSession> = {}): EmployeeSession => ({
  id: 's1',
  employeeId: 'e1',
  employeeName: 'Rina',
  device: { id: 'd1', name: 'Tablet depan', code: 'KSR1' },
  startedAt: '2026-12-17T10:00:00.000Z',
  lastSeenAt: '2026-12-17T10:00:00.000Z',
  active: true,
  endedAt: null,
  endReason: null,
  endedBy: null,
  ...over,
})

const activeElsewhere = (s: EmployeeSession) =>
  new AppError('EMPLOYEE_SESSION_ACTIVE', 'Rina sedang masuk', { status: 409, details: { session: s } })

const gateway = (start: EmployeeSessionGateway['start']): EmployeeSessionGateway => ({
  start: vi.fn(start),
  heartbeat: vi.fn(),
  end: vi.fn(),
  listActive: vi.fn(),
  endByOwner: vi.fn(),
})

describe('claimEmployeeSession', () => {
  it('ok, konflik, offline, ditolak', async () => {
    expect((await claimEmployeeSession(gateway(async () => session()), { employeeId: 'e1' })).kind).toBe('ok')

    const other = session({ id: 's0', device: { id: 'd2', name: 'Tablet 2', code: 'KSR2' } })
    const c = await claimEmployeeSession(gateway(async () => { throw activeElsewhere(other) }), { employeeId: 'e1' })
    expect(c).toEqual({ kind: 'conflict', other })

    const off = await claimEmployeeSession(gateway(async () => { throw new AppError('NETWORK', 'x') }), { employeeId: 'e1' })
    expect(off.kind).toBe('offline')
    const s500 = await claimEmployeeSession(gateway(async () => { throw new AppError('HTTP_502', 'x', { status: 502 }) }), { employeeId: 'e1' })
    expect(s500.kind).toBe('offline')

    const denied = await claimEmployeeSession(
      gateway(async () => { throw new AppError('EMPLOYEE_INACTIVE', 'Rina sudah dinonaktifkan', { status: 403 }) }),
      { employeeId: 'e1' },
    )
    expect(denied).toEqual({ kind: 'denied', message: 'Rina sudah dinonaktifkan' })
  })
})

describe('reconcileOfflineClaim: login terakhir menang', () => {
  it('perangkat lain login lebih baru: perangkat ini kalah, tanpa force', async () => {
    const newer = session({ id: 's9', startedAt: '2026-12-17T10:30:00.000Z' })
    const gw = gateway(async () => { throw activeElsewhere(newer) })
    const r = await reconcileOfflineClaim(gw, { employeeId: 'e1', startedAt: '2026-12-17T10:10:00.000Z' })
    expect(r).toEqual({ kind: 'lost', other: newer })
    expect(gw.start).toHaveBeenCalledTimes(1)
  })

  it('perangkat lain login lebih lama: ambil alih dengan force', async () => {
    const older = session({ id: 's0', startedAt: '2026-12-17T09:00:00.000Z' })
    const gw = gateway(async (input) => {
      if (!input.force) throw activeElsewhere(older)
      return session({ id: 's2' })
    })
    const r = await reconcileOfflineClaim(gw, { employeeId: 'e1', startedAt: '2026-12-17T10:10:00.000Z' })
    expect(r.kind).toBe('ok')
    expect(gw.start).toHaveBeenLastCalledWith({ employeeId: 'e1', startedAt: '2026-12-17T10:10:00.000Z', force: true })
  })
})

describe('endedMessage', () => {
  it('menyebut perangkat yang mengambil alih', () => {
    expect(endedMessage(session({ endReason: 'taken_over', endedBy: { id: 'd2', name: 'Tablet 2', code: 'KSR2' } }))).toBe(
      'Rina masuk di perangkat Tablet 2 (KSR2), jadi keluar dari perangkat ini.',
    )
  })
})
