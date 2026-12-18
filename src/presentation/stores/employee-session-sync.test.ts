import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AppError } from '@/core/lib/result'
import type { EmployeeSession, EmployeeSessionEndReason } from '@/domain/entities/employee-session'
import type { EmployeeSessionGateway } from '@/domain/repositories'

/**
 * Server tiruan yang mengikuti aturan backend (lairs-be EmployeeSessionsService):
 * satu sesi aktif per karyawan, 409 bila aktif di perangkat lain kecuali force,
 * perangkat yang sama mengganti sesinya sendiri. Aturan server sendiri dites di lairs-be.
 */
type Row = EmployeeSession & { deviceId: string }
const server = {
  online: true,
  rows: [] as Row[],
  seq: 0,
  reset() {
    this.online = true
    this.rows = []
    this.seq = 0
  },
  active(employeeId: string) {
    return this.rows.find((r) => r.employeeId === employeeId && r.active)
  },
  endRow(r: Row, reason: EmployeeSessionEndReason, by: Row['device'] | null = null) {
    Object.assign(r, { active: false, endedAt: new Date().toISOString(), endReason: reason, endedBy: by })
  },
}
const view = (r: Row): EmployeeSession => {
  const s: Partial<Row> = { ...r }
  delete s.deviceId
  return s as EmployeeSession
}
const devices = {
  here: { id: 'dev-here', name: 'Tablet depan', code: 'KSR1' },
  other: { id: 'dev-other', name: 'Tablet 2', code: 'KSR2' },
}

/** Gateway untuk satu perangkat. */
const gatewayFor = (device: Row['device']): EmployeeSessionGateway => {
  const net = () => {
    if (!server.online) throw new AppError('NETWORK', 'Tidak bisa terhubung ke server.')
  }
  return {
    async start({ employeeId, startedAt, force }) {
      net()
      const existing = server.active(employeeId)
      if (existing) {
        if (existing.deviceId === device.id) server.endRow(existing, 'logout')
        else if (!force) throw new AppError('EMPLOYEE_SESSION_ACTIVE', 'aktif di perangkat lain', { status: 409, details: { session: view(existing) } })
        else server.endRow(existing, 'taken_over', device)
      }
      for (const r of server.rows) if (r.active && r.deviceId === device.id) server.endRow(r, 'logout')
      const row: Row = {
        id: `s${++server.seq}`,
        employeeId,
        employeeName: employeeId === 'rina' ? 'Rina' : 'Budi',
        device,
        deviceId: device.id,
        startedAt: startedAt ?? new Date().toISOString(),
        lastSeenAt: new Date().toISOString(),
        active: true,
        endedAt: null,
        endReason: null,
        endedBy: null,
      }
      server.rows.push(row)
      return view(row)
    },
    async heartbeat(id) {
      net()
      const r = server.rows.find((x) => x.id === id && x.deviceId === device.id)
      if (!r) throw new AppError('NOT_FOUND', 'Sesi karyawan tidak ditemukan', { status: 404 })
      return view(r)
    },
    async end(id) {
      net()
      const r = server.rows.find((x) => x.id === id && x.deviceId === device.id)
      if (!r) throw new AppError('NOT_FOUND', 'Sesi karyawan tidak ditemukan', { status: 404 })
      if (r.active) server.endRow(r, 'logout')
    },
    listActive: async () => server.rows.filter((r) => r.active).map(view),
    endByOwner: async (id) => {
      const r = server.rows.find((x) => x.id === id)
      if (r?.active) server.endRow(r, 'ended_by_owner')
    },
  }
}
const here = gatewayFor(devices.here)
const other = gatewayFor(devices.other)

vi.mock('@/di/container', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/di/container')>()
  return { ...real, container: () => ({ ...real.container(), employeeSessions: here }) }
})

const { syncEmployeeSession } = await import('./employee-session-sync')
const { useCashierStore } = await import('./cashier-store')
const { useSessionStore } = await import('./session-store')
const { claimEmployeeSession } = await import('@/domain/usecases/employee-session')

const rina = { id: 'rina', name: 'Rina', role: 'kasir' as const }
const iso = (minutesAgo: number) => new Date(Date.now() - minutesAgo * 60_000).toISOString()

/** Alur layar PIN: PIN benar -> klaim; offline -> tetap masuk dengan klaim tertunda. */
async function pinLogin(force = false) {
  const startedAt = new Date().toISOString()
  const r = await claimEmployeeSession(here, { employeeId: rina.id, startedAt, force })
  if (r.kind === 'conflict' || r.kind === 'denied') return r
  useCashierStore.getState().signIn(rina, { id: r.kind === 'ok' ? r.session.id : null, startedAt })
  return r
}

beforeEach(() => {
  server.reset()
  useCashierStore.setState({ cashier: null, session: null, pendingEnds: [], notice: null })
  useSessionStore.setState({ deviceToken: 'tok', device: { id: devices.here.id, name: devices.here.name, code: devices.here.code } })
})

describe('sesi karyawan online', () => {
  it('masuk mengklaim sesi; heartbeat menjaga tetap masuk', async () => {
    expect((await pinLogin()).kind).toBe('ok')
    await syncEmployeeSession()
    expect(useCashierStore.getState().cashier?.id).toBe('rina')
    expect(server.active('rina')?.device.code).toBe('KSR1')
  })

  it('aktif di perangkat lain: layar PIN mendapat konflik, ambil alih mengakhiri sesi di sana', async () => {
    await other.start({ employeeId: 'rina' })
    const r = await pinLogin()
    expect(r.kind).toBe('conflict')
    expect(useCashierStore.getState().cashier).toBeNull()
    expect((await pinLogin(true)).kind).toBe('ok')
    expect(server.rows.find((x) => x.deviceId === devices.other.id)?.endReason).toBe('taken_over')
  })

  it('diambil alih perangkat lain: heartbeat berikutnya menendang ke layar PIN dengan alasan', async () => {
    await pinLogin()
    await other.start({ employeeId: 'rina', force: true })
    await syncEmployeeSession()
    const s = useCashierStore.getState()
    expect(s.cashier).toBeNull()
    expect(s.notice).toBe('Rina masuk di perangkat Tablet 2 (KSR2), jadi keluar dari perangkat ini.')
  })

  it('dikeluarkan pemilik dari dashboard', async () => {
    await pinLogin()
    await here.endByOwner(useCashierStore.getState().session!.id!)
    await syncEmployeeSession()
    expect(useCashierStore.getState().notice).toContain('dikeluarkan')
  })
})

describe('sesi karyawan offline (offline first)', () => {
  it('server tidak terjangkau: tetap masuk; heartbeat gagal tidak menendang', async () => {
    server.online = false
    expect((await pinLogin()).kind).toBe('offline')
    expect(useCashierStore.getState().session).toMatchObject({ id: null })
    await syncEmployeeSession()
    expect(useCashierStore.getState().cashier?.id).toBe('rina')
  })

  it('online lagi tanpa bentrok: klaim tertunda terkirim', async () => {
    server.online = false
    await pinLogin()
    server.online = true
    await syncEmployeeSession()
    const s = useCashierStore.getState()
    expect(s.session?.id).toBe(server.active('rina')?.id)
    expect(server.active('rina')?.device.code).toBe('KSR1')
  })

  it('login terakhir menang: perangkat lain login SETELAH login offline di sini -> perangkat ini keluar', async () => {
    server.online = false
    useCashierStore.getState().signIn(rina, { id: null, startedAt: iso(10) })
    server.online = true
    await other.start({ employeeId: 'rina', startedAt: iso(2) })
    await syncEmployeeSession()
    const s = useCashierStore.getState()
    expect(s.cashier).toBeNull()
    expect(s.notice).toContain('Tablet 2 (KSR2) lebih baru')
    expect(server.active('rina')?.device.code).toBe('KSR2')
  })

  it('login terakhir menang: perangkat lain login SEBELUM login offline di sini -> ambil alih', async () => {
    await other.start({ employeeId: 'rina', startedAt: iso(30) })
    server.online = false
    useCashierStore.getState().signIn(rina, { id: null, startedAt: iso(5) })
    server.online = true
    await syncEmployeeSession()
    expect(useCashierStore.getState().cashier?.id).toBe('rina')
    expect(server.active('rina')?.device.code).toBe('KSR1')
    expect(server.rows.find((x) => x.deviceId === devices.other.id)?.endReason).toBe('taken_over')
  })

  it('kunci layar saat offline: sesi diakhiri di server begitu online', async () => {
    await pinLogin()
    const id = useCashierStore.getState().session!.id!
    server.online = false
    useCashierStore.getState().lock()
    await syncEmployeeSession()
    expect(useCashierStore.getState().pendingEnds).toEqual([id])
    expect(server.active('rina')?.id).toBe(id)
    server.online = true
    await syncEmployeeSession()
    expect(useCashierStore.getState().pendingEnds).toEqual([])
    expect(server.active('rina')).toBeUndefined()
  })

  it('karyawan lain masuk di perangkat yang sama: sesi karyawan sebelumnya diakhiri', async () => {
    await pinLogin()
    const first = useCashierStore.getState().session!.id!
    const r = await claimEmployeeSession(here, { employeeId: 'budi', startedAt: new Date().toISOString() })
    expect(r.kind).toBe('ok')
    useCashierStore.getState().signIn({ id: 'budi', name: 'Budi', role: 'kasir' }, { id: r.kind === 'ok' ? r.session.id : null, startedAt: new Date().toISOString() })
    await syncEmployeeSession()
    expect(server.rows.find((x) => x.id === first)?.active).toBe(false)
    expect(useCashierStore.getState().pendingEnds).toEqual([])
  })
})
