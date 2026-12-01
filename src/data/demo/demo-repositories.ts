import { db } from '../db/database'
import { demoCategories, demoEmployees, demoMenu, demoOwner, demoReceiptSettings, demoTenant } from './seed'
import { summarize } from '@/domain/usecases/dashboard'
import { isoDate } from '@/core/lib/date'
import { randomSaltHex, hashPin, safeEqual } from '@/core/lib/crypto'
import { uuidv7 } from '@/core/lib/id'
import type { AdminRepository, AuthRepository, DeviceRepository, SyncGateway } from '@/domain/repositories'
import type { AuthSession, LoginInput, RegisterInput, Owner, Tenant } from '@/domain/entities/auth'
import type { Employee, EmployeeInput } from '@/domain/entities/employee'
import type { ReceiptSettings } from '@/domain/entities/receipt-settings'
import type { OutboxEntry } from '@/domain/entities/sync'

/**
 * Implementasi port untuk mode lokal: semua jalan di perangkat (IndexedDB), tanpa backend.
 * Dipakai untuk mode demo, dan otomatis bila VITE_API_BASE_URL kosong.
 * Satu browser menyimpan satu akun kafe lokal; email demo selalu bisa dipakai.
 */
const DEMO_EMAIL = 'demo@laris.id'
const ACCOUNT_KEY = 'localAccount'
const ACTIVE_KEY = 'localActiveAccount'

interface LocalAccount {
  tenant: Tenant
  owner: Owner
  pwSalt: string
  pwHash: string
}

const wait = (ms = 250) => new Promise((r) => setTimeout(r, ms))
const toSession = (tenant: Tenant, owner: Owner): AuthSession => ({ accessToken: 'demo', refreshToken: 'demo', tenant, owner })

async function localAccount(): Promise<LocalAccount | undefined> {
  return (await db.kv.get(ACCOUNT_KEY))?.value as LocalAccount | undefined
}
/** Akun yang sedang dipakai: akun lokal hasil daftar, atau undefined untuk akun demo. */
async function activeAccount(): Promise<LocalAccount | undefined> {
  const useLocal = (await db.kv.get(ACTIVE_KEY))?.value === 'local'
  return useLocal ? localAccount() : undefined
}
/** Ganti akun aktif. Bila berganti akun, data transaksi akun sebelumnya dihapus dari perangkat. */
async function setActive(which: 'local' | 'demo') {
  const prev = (await db.kv.get(ACTIVE_KEY))?.value
  await db.transaction('rw', [db.kv, db.orders, db.shifts, db.outbox, db.sequences, db.employees, db.categories, db.menuItems], async () => {
    if (prev !== undefined && prev !== which) {
      await Promise.all([db.orders, db.shifts, db.outbox, db.sequences, db.employees, db.categories, db.menuItems].map((t) => t.clear()))
    }
    await db.kv.put({ key: ACTIVE_KEY, value: which })
  })
}

export class DemoAuthRepository implements AuthRepository {
  async login(input: LoginInput) {
    await wait()
    const email = input.email.trim().toLowerCase()
    if (email === DEMO_EMAIL) {
      await setActive('demo')
      return toSession(demoTenant, demoOwner)
    }
    const acc = await localAccount()
    if (acc && acc.owner.email === email && safeEqual(await hashPin(input.password, acc.pwSalt), acc.pwHash)) {
      await setActive('local')
      return toSession(acc.tenant, acc.owner)
    }
    throw new Error('Email atau kata sandi salah')
  }
  async register(input: RegisterInput) {
    await wait()
    const email = input.email.trim().toLowerCase()
    if (email === DEMO_EMAIL) throw new Error('Email ini dipakai untuk demo. Pakai email lain.')
    const existing = await localAccount()
    if (existing && existing.owner.email !== email) {
      throw new Error(`Perangkat ini sudah dipakai akun ${existing.owner.email}. Masuk dengan akun itu.`)
    }
    const pwSalt = randomSaltHex()
    const acc: LocalAccount = {
      tenant: { id: existing?.tenant.id ?? uuidv7(), name: input.cafeName.trim() },
      owner: { id: existing?.owner.id ?? uuidv7(), name: input.ownerName.trim(), email },
      pwSalt,
      pwHash: await hashPin(input.password, pwSalt),
    }
    await db.kv.put({ key: ACCOUNT_KEY, value: acc })
    await setActive('local')
    return toSession(acc.tenant, acc.owner)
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

// Data "server" disimpan per akun supaya akun demo dan akun lokal tidak tercampur.
const empKey = async () => ((await activeAccount()) ? 'localEmployees' : 'demoEmployees')
const settingsKey = async () => ((await activeAccount()) ? 'localServerReceipt' : 'demoServerReceipt')

async function serverEmployees(): Promise<Employee[]> {
  const key = await empKey()
  const row = await db.kv.get(key)
  if (row) return row.value as Employee[]
  const list = await demoEmployees((await activeAccount())?.owner.name)
  await db.kv.put({ key, value: list })
  return list
}
async function serverSettings(): Promise<ReceiptSettings> {
  const saved = (await db.kv.get(await settingsKey()))?.value as ReceiptSettings | undefined
  if (saved) return saved
  const acc = await activeAccount()
  return acc ? { ...demoReceiptSettings, name: acc.tenant.name, address: '', contact: '', header: '', footer: 'Terima kasih!' } : demoReceiptSettings
}

export class DemoSyncGateway implements SyncGateway {
  async pull() {
    return {
      cursor: new Date().toISOString(),
      serverTime: new Date().toISOString(),
      tenant: (await activeAccount())?.tenant ?? demoTenant,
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
    await db.kv.put({ key: await empKey(), value: [...list, e] })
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
    await db.kv.put({ key: await empKey(), value: next })
    if (!updated) throw new Error('Karyawan tidak ditemukan')
    return updated
  }
  async receiptSettings() {
    return serverSettings()
  }
  async saveReceiptSettings(s: ReceiptSettings) {
    await db.kv.put({ key: await settingsKey(), value: s })
    return s
  }
}
