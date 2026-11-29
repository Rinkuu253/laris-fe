import { db } from '../db/database'
import { demoCategories, demoEmployees, demoMenu, demoOwner, demoReceiptSettings, demoTenant } from './seed'
import { summarize } from '@/domain/usecases/dashboard'
import { isoDate } from '@/core/lib/date'
import { randomSaltHex, hashPin } from '@/core/lib/crypto'
import { uuidv7 } from '@/core/lib/id'
import type { AdminRepository, AuthRepository, DeviceRepository, SyncGateway } from '@/domain/repositories'
import type { AuthSession } from '@/domain/entities/auth'
import type { Employee, EmployeeInput } from '@/domain/entities/employee'
import type { ReceiptSettings } from '@/domain/entities/receipt-settings'
import type { OutboxEntry } from '@/domain/entities/sync'

/**
 * Implementasi port untuk mode demo: semua jalan di perangkat, tanpa backend.
 * Berguna untuk mencoba alur dan untuk pengembangan UI sebelum lairs-be siap.
 */
const session = (): AuthSession => ({ accessToken: 'demo', refreshToken: 'demo', tenant: demoTenant, owner: demoOwner })
const wait = (ms = 250) => new Promise((r) => setTimeout(r, ms))

export class DemoAuthRepository implements AuthRepository {
  async login() {
    await wait()
    return session()
  }
  async register() {
    await wait()
    return session()
  }
  async logout() {}
}

export class DemoDeviceRepository implements DeviceRepository {
  async register(input: { name: string; code: string }) {
    await wait()
    return { device: { id: `dev-${input.code}`, ...input }, deviceToken: 'demo-device' }
  }
  async list() {
    return [{ id: 'dev-KSR1', name: 'Tablet depan', code: 'KSR1' }]
  }
}

const EMP_KEY = 'demoEmployees'
const SETTINGS_KEY = 'demoServerReceipt'

async function serverEmployees(): Promise<Employee[]> {
  const row = await db.kv.get(EMP_KEY)
  if (row) return row.value as Employee[]
  const list = await demoEmployees()
  await db.kv.put({ key: EMP_KEY, value: list })
  return list
}
async function serverSettings(): Promise<ReceiptSettings> {
  return ((await db.kv.get(SETTINGS_KEY))?.value as ReceiptSettings | undefined) ?? demoReceiptSettings
}

export class DemoSyncGateway implements SyncGateway {
  async pull() {
    return {
      cursor: new Date().toISOString(),
      serverTime: new Date().toISOString(),
      tenant: demoTenant,
      categories: demoCategories,
      menuItems: demoMenu,
      employees: await serverEmployees(),
      receiptSettings: await serverSettings(),
    }
  }
  async push(entries: OutboxEntry[]) {
    await wait(400)
    if (!navigator.onLine) throw new Error('Offline')
    return entries.map((e) => ({ id: e.id, status: 'ok' as const }))
  }
}

export class DemoAdminRepository implements AdminRepository {
  async dashboard(from: string, to: string) {
    const orders = await db.orders.toArray()
    const span = (new Date(to).getTime() - new Date(from).getTime()) / 86_400_000 + 1
    const prevTo = new Date(new Date(from).getTime() - 86_400_000)
    const prevFrom = new Date(prevTo.getTime() - (span - 1) * 86_400_000)
    const prev = orders.filter((o) => {
      const d = isoDate(new Date(o.paidAt))
      return d >= isoDate(prevFrom) && d <= isoDate(prevTo)
    })
    const s = summarize(orders, from, to, prev)
    const pending = await db.outbox.where('status').equals('pending').count()
    return { ...s, unsyncedDevices: pending ? [{ code: 'KSR1', lastSyncAt: null }] : [] }
  }
  async employees() {
    return serverEmployees()
  }
  async createEmployee(input: EmployeeInput) {
    const list = await serverEmployees()
    const salt = randomSaltHex()
    const e: Employee = { id: uuidv7(), name: input.name, role: input.role, pinSalt: salt, pinHash: await hashPin(input.pin, salt), active: true }
    await db.kv.put({ key: EMP_KEY, value: [...list, e] })
    return e
  }
  async updateEmployee(id: string, patch: Partial<EmployeeInput> & { active?: boolean }) {
    const list = await serverEmployees()
    let updated: Employee | undefined
    const next = await Promise.all(
      list.map(async (e) => {
        if (e.id !== id) return e
        const salt = patch.pin ? randomSaltHex() : e.pinSalt
        updated = {
          ...e,
          name: patch.name ?? e.name,
          role: patch.role ?? e.role,
          active: patch.active ?? e.active,
          pinSalt: salt,
          pinHash: patch.pin ? await hashPin(patch.pin, salt) : e.pinHash,
        }
        return updated
      }),
    )
    await db.kv.put({ key: EMP_KEY, value: next })
    if (!updated) throw new Error('Karyawan tidak ditemukan')
    return updated
  }
  async receiptSettings() {
    return serverSettings()
  }
  async saveReceiptSettings(s: ReceiptSettings) {
    await db.kv.put({ key: SETTINGS_KEY, value: s })
    return s
  }
}
