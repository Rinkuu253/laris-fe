import { db } from '../db/database'
import { demoCategories, demoEmployees, demoMenu, demoOwner, demoPaymentSettings, demoReceiptSettings, demoTables, demoTenant } from './seed'
import { summarize } from '@/domain/usecases/dashboard'
import { isoDate } from '@/core/lib/date'
import { randomSaltHex, hashPin, safeEqual } from '@/core/lib/crypto'
import { uuidv7 } from '@/core/lib/id'
import type { AdminRepository, AuthRepository, DeviceRepository, SyncGateway } from '@/domain/repositories'
import type { AuthSession, LoginInput, RegisterInput, Owner, Tenant } from '@/domain/entities/auth'
import type { Employee, EmployeeInput } from '@/domain/entities/employee'
import type { ReceiptSettings } from '@/domain/entities/receipt-settings'
import type { Category, CategoryInput, MenuItem, MenuItemInput } from '@/domain/entities/menu'
import type { OutboxEntry } from '@/domain/entities/sync'
import type { Device } from '@/domain/entities/device'
import type { DiningTable, TableInput } from '@/domain/entities/table'
import { defaultPaymentSettings, normalizePaymentSettings, type PaymentSettings } from '@/domain/entities/payment-settings'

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
  await db.transaction('rw', [db.kv, db.orders, db.shifts, db.outbox, db.sequences, db.employees, db.categories, db.menuItems, db.diningTables], async () => {
    if (prev !== undefined && prev !== which) {
      await Promise.all([db.orders, db.shifts, db.outbox, db.sequences, db.employees, db.categories, db.menuItems, db.diningTables].map((t) => t.clear()))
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

const devKey = async () => ((await activeAccount()) ? 'localDevices' : 'demoDevices')
const LAST_SYNC_KEY = 'demoLastSync'

async function serverDevices(): Promise<Device[]> {
  return ((await db.kv.get(await devKey()))?.value as Device[] | undefined) ?? []
}

export class DemoDeviceRepository implements DeviceRepository {
  async register(input: { name: string; code: string }) {
    await wait()
    const device: Device = { id: `dev-${input.code}`, ...input, lastSyncAt: null, createdAt: new Date().toISOString() }
    const list = (await serverDevices()).filter((d) => d.code !== input.code)
    await db.kv.put({ key: await devKey(), value: [...list, device] })
    return { device: { id: device.id, name: device.name, code: device.code }, deviceToken: 'demo-device' }
  }
  async list() {
    const lastSyncAt = ((await db.kv.get(LAST_SYNC_KEY))?.value as string | undefined) ?? null
    return (await serverDevices()).map((d) => ({ ...d, lastSyncAt }))
  }
  async revoke(id: string) {
    const list = await serverDevices()
    if (!list.some((d) => d.id === id)) throw new Error('Perangkat tidak ditemukan')
    await db.kv.put({ key: await devKey(), value: list.filter((d) => d.id !== id) })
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

// Menu "server" per akun. Data yang dihapus disimpan sebagai tombstone (deleted: true)
// supaya tarik berikutnya ikut menghapus salinan di kasir.
const catKey = async () => ((await activeAccount()) ? 'localCategories' : 'demoCategoriesStore')
const menuKey = async () => ((await activeAccount()) ? 'localMenu' : 'demoMenuStore')

async function serverCategories(): Promise<Category[]> {
  const row = await db.kv.get(await catKey())
  return row ? (row.value as Category[]) : demoCategories
}
async function serverMenu(): Promise<MenuItem[]> {
  const row = await db.kv.get(await menuKey())
  return row ? (row.value as MenuItem[]) : demoMenu
}
// Meja dan pengaturan pembayaran "server" per akun. Akun lokal baru mulai tanpa meja.
const tableKey = async () => ((await activeAccount()) ? 'localTables' : 'demoTablesStore')
const paymentKey = async () => ((await activeAccount()) ? 'localPayment' : 'demoPaymentStore')

async function serverTables(): Promise<DiningTable[]> {
  const row = await db.kv.get(await tableKey())
  if (row) return row.value as DiningTable[]
  return (await activeAccount()) ? [] : demoTables
}
async function serverPayment(): Promise<PaymentSettings> {
  const row = await db.kv.get(await paymentKey())
  if (row) return row.value as PaymentSettings
  return (await activeAccount()) ? defaultPaymentSettings : demoPaymentSettings
}
const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

const withAddonIds = (addons: MenuItemInput['addons']) => addons.map((a) => ({ id: a.id ?? uuidv7(), name: a.name, price: a.price }))

export class DemoSyncGateway implements SyncGateway {
  async pull() {
    return {
      cursor: new Date().toISOString(),
      serverTime: new Date().toISOString(),
      tenant: (await activeAccount())?.tenant ?? demoTenant,
      categories: await serverCategories(),
      menuItems: await serverMenu(),
      employees: await serverEmployees(),
      receiptSettings: await serverSettings(),
      tables: await serverTables(),
      paymentSettings: await serverPayment(),
    }
  }
  async push(entries: OutboxEntry[]) {
    await wait(400)
    if (!navigator.onLine) throw new Error('Offline')
    await db.kv.put({ key: LAST_SYNC_KEY, value: new Date().toISOString() })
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
  async categories() {
    return (await serverCategories()).filter((c) => !c.deleted).sort((a, b) => a.sort - b.sort)
  }
  async createCategory(input: CategoryInput) {
    const list = await serverCategories()
    const c: Category = { id: uuidv7(), name: input.name, sort: input.sort || Math.max(0, ...list.map((x) => x.sort)) + 1, deleted: false }
    await db.kv.put({ key: await catKey(), value: [...list, c] })
    return c
  }
  async updateCategory(id: string, patch: Partial<CategoryInput>) {
    const list = await serverCategories()
    const cur = list.find((c) => c.id === id && !c.deleted)
    if (!cur) throw new Error('Kategori tidak ditemukan')
    const next = { ...cur, ...patch }
    await db.kv.put({ key: await catKey(), value: list.map((c) => (c.id === id ? next : c)) })
    return next
  }
  async deleteCategory(id: string) {
    const menu = await serverMenu()
    if (menu.some((m) => m.categoryId === id && !m.deleted)) throw new Error('Kategori masih punya menu. Pindahkan atau hapus menunya dulu.')
    const list = await serverCategories()
    await db.kv.put({ key: await catKey(), value: list.map((c) => (c.id === id ? { ...c, deleted: true } : c)) })
  }
  async menuItems() {
    return (await serverMenu()).filter((m) => !m.deleted)
  }
  async createMenuItem(input: MenuItemInput) {
    const list = await serverMenu()
    const item: MenuItem = { id: uuidv7(), ...input, addons: withAddonIds(input.addons), deleted: false }
    await db.kv.put({ key: await menuKey(), value: [...list, item] })
    return item
  }
  async updateMenuItem(id: string, patch: Partial<MenuItemInput>) {
    const list = await serverMenu()
    const cur = list.find((m) => m.id === id && !m.deleted)
    if (!cur) throw new Error('Menu tidak ditemukan')
    const next: MenuItem = { ...cur, ...patch, addons: patch.addons ? withAddonIds(patch.addons) : cur.addons }
    await db.kv.put({ key: await menuKey(), value: list.map((m) => (m.id === id ? next : m)) })
    return next
  }
  async deleteMenuItem(id: string) {
    const list = await serverMenu()
    await db.kv.put({ key: await menuKey(), value: list.map((m) => (m.id === id ? { ...m, deleted: true } : m)) })
  }
  async tables() {
    return (await serverTables()).filter((t) => !t.deleted).sort((a, b) => a.sort - b.sort)
  }
  async createTable(input: TableInput) {
    const list = await serverTables()
    if (list.some((t) => !t.deleted && sameName(t.name, input.name))) throw new Error('Nama meja sudah dipakai')
    const t: DiningTable = { id: uuidv7(), ...input, sort: Math.max(0, ...list.map((x) => x.sort)) + 1, deleted: false }
    await db.kv.put({ key: await tableKey(), value: [...list, t] })
    return t
  }
  async updateTable(id: string, patch: Partial<TableInput> & { sort?: number }) {
    const list = await serverTables()
    const cur = list.find((t) => t.id === id && !t.deleted)
    if (!cur) throw new Error('Meja tidak ditemukan')
    if (patch.name !== undefined && list.some((t) => t.id !== id && !t.deleted && sameName(t.name, patch.name!))) throw new Error('Nama meja sudah dipakai')
    const next = { ...cur, ...patch }
    await db.kv.put({ key: await tableKey(), value: list.map((t) => (t.id === id ? next : t)) })
    return next
  }
  async deleteTable(id: string) {
    const list = await serverTables()
    await db.kv.put({ key: await tableKey(), value: list.map((t) => (t.id === id ? { ...t, deleted: true } : t)) })
  }
  async paymentSettings() {
    return serverPayment()
  }
  async savePaymentSettings(s: PaymentSettings) {
    const clean = normalizePaymentSettings(s)
    await db.kv.put({ key: await paymentKey(), value: clean })
    return clean
  }
}
