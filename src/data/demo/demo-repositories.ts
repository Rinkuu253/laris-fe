import { MAX_ACTIVE_DEVICES, MAX_ACTIVE_EMPLOYEES } from '@/domain/entities/employee-session'
import { db } from '../db/database'
import { demoAddonGroups, demoCategories, demoDiscounts, demoMembers, demoEmployees, demoMenu, demoOutletProfile, demoOwner, demoPaymentSettings, demoReceiptSettings, demoSharedAddons, demoTables, demoTenant } from './seed'
import { summarize } from '@/domain/usecases/dashboard'
import { isoDate } from '@/core/lib/date'
import { randomSaltHex, hashPin, safeEqual } from '@/core/lib/crypto'
import { uuidv7 } from '@/core/lib/id'
import type { AdminRepository, AuthRepository, DeviceRepository, SyncGateway } from '@/domain/repositories'
import type { AuthSession, LoginInput, RegisterInput, Owner, Tenant, OnboardingStatus } from '@/domain/entities/auth'
import type { Employee, EmployeeInput, OwnerSetupInput } from '@/domain/entities/employee'
import type { ReceiptSettings } from '@/domain/entities/receipt-settings'
import type { AddonGroup, AddonGroupInput, Category, CategoryInput, MenuItem, MenuItemInput, SharedAddon, SharedAddonInput } from '@/domain/entities/menu'
import type { Discount, DiscountInput } from '@/domain/entities/discount'
import { isServiceTaxName, MANUAL_TAX_PRODUCT_ID, type TaxRule, type TaxRuleSave } from '@/domain/entities/tax'
import { defaultOutletProfile, normalizeOutletProfile, type OutletProfile } from '@/domain/entities/outlet-profile'
import type { OutboxEntry } from '@/domain/entities/sync'
import type { Device } from '@/domain/entities/device'
import type { DiningTable, TableInput } from '@/domain/entities/table'
import { defaultPaymentSettings, normalizePaymentSettings, type PaymentSettings } from '@/domain/entities/payment-settings'
import { defaultMemberSettings, memberSettingsSchema, searchMembers, type Member, type MemberInput, type MemberOrder, type MemberSettings } from '@/domain/entities/member'
import type { PaidOrder } from '@/domain/entities/order'
import type { OrderEvent, TransactionDetail, TransactionRow } from '@/domain/entities/transaction'
import { lineTotal } from '@/domain/usecases/calculate-totals'
import { MEMBER_SETTINGS_KEY } from '../repositories/member-local'
import { env } from '@/core/config/env'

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
  /** Null = onboarding belum selesai. Akun lokal lama (tanpa kolom ini) dianggap selesai. */
  onboardedAt?: string | null
}

const wait = (ms = 250) => new Promise((r) => setTimeout(r, ms))
const toSession = (tenant: Tenant, owner: Owner, onboardedAt?: string | null): AuthSession => ({
  accessToken: 'demo',
  refreshToken: 'demo',
  tenant: onboardedAt === undefined ? tenant : { ...tenant, onboardedAt },
  owner,
})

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
  const tables = [db.orders, db.shifts, db.outbox, db.sequences, db.employees, db.categories, db.menuItems, db.diningTables, db.sharedAddons, db.addonGroups, db.discounts, db.members]
  await db.transaction('rw', [db.kv, ...tables], async () => {
    if (prev !== undefined && prev !== which) {
      await Promise.all(tables.map((t) => t.clear()))
    }
    await db.kv.put({ key: ACTIVE_KEY, value: which })
  })
}

export class DemoAuthRepository implements AuthRepository {
  async login(input: LoginInput) {
    await wait()
    const email = input.email.trim().toLowerCase()
    if (email === DEMO_EMAIL) {
      if (!env.demoEnabled) throw new Error('Mode demo tidak tersedia')
      await setActive('demo')
      return toSession(demoTenant, demoOwner)
    }
    const acc = await localAccount()
    if (acc && acc.owner.email === email && safeEqual(await hashPin(input.password, acc.pwSalt), acc.pwHash)) {
      await setActive('local')
      return toSession(acc.tenant, acc.owner, acc.onboardedAt)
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
      onboardedAt: existing ? existing.onboardedAt : null,
    }
    if (!existing) {
      // Akun baru mulai kosong (tanpa karyawan dan menu contoh); pemilik menyiapkannya lewat onboarding.
      await db.kv.bulkPut([
        { key: 'localEmployees', value: [] },
        { key: 'localCategories', value: [] },
        { key: 'localMenu', value: [] },
      ])
    }
    await db.kv.put({ key: ACCOUNT_KEY, value: acc })
    await setActive('local')
    return toSession(acc.tenant, acc.owner, acc.onboardedAt)
  }
  async logout() {}
  async onboardingStatus(): Promise<OnboardingStatus> {
    const acc = await activeAccount()
    const emps = await serverEmployees()
    const owner = emps.find((e) => e.role === 'pemilik' && e.active) ?? null
    const profile = await serverOutlet()
    return {
      onboardedAt: acc ? (acc.onboardedAt === undefined ? new Date(0).toISOString() : acc.onboardedAt) : new Date(0).toISOString(),
      ownerEmployee: owner ? { id: owner.id, name: owner.name } : null,
      progress: {
        ownerPin: !!owner,
        outletProfile: !!(profile.address.trim() || profile.phone.trim()),
        device: (await serverDevices()).length > 0,
        menu: (await serverMenu()).some((m) => !m.deleted),
        employees: emps.some((e) => e.role !== 'pemilik' && e.active),
      },
    }
  }
  async setOwnerPin(input: OwnerSetupInput): Promise<Employee> {
    const list = await serverEmployees()
    const salt = randomSaltHex()
    const pinHash = await hashPin(input.pin, salt)
    const current = list.find((e) => e.role === 'pemilik')
    const owner: Employee = current
      ? { ...current, name: input.name.trim(), pinSalt: salt, pinHash, active: true }
      : { id: uuidv7(), name: input.name.trim(), role: 'pemilik', pinSalt: salt, pinHash, active: true }
    await db.kv.put({ key: await empKey(), value: current ? list.map((e) => (e.id === owner.id ? owner : e)) : [...list, owner] })
    return owner
  }
  async completeOnboarding() {
    const acc = await activeAccount()
    if (!(await serverEmployees()).some((e) => e.role === 'pemilik' && e.active)) {
      throw new Error('Buat PIN pemilik dulu sebelum menyelesaikan persiapan')
    }
    const onboardedAt = acc?.onboardedAt ?? new Date().toISOString()
    if (acc) await db.kv.put({ key: ACCOUNT_KEY, value: { ...acc, onboardedAt } })
    return { onboardedAt }
  }
  async publicConfig() {
    return { allowRegister: true, limits: { devices: MAX_ACTIVE_DEVICES, employees: MAX_ACTIVE_EMPLOYEES, employeeSessionStaleMinutes: 720 } }
  }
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
const empKey = async () => ((await activeAccount()) ? 'localEmployees' : 'demoEmployees6')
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
  return acc ? { ...demoReceiptSettings, header: '', footer: 'Terima kasih!' } : demoReceiptSettings
}

// Profil outlet, add-on bersama, dan diskon "server" per akun. Akun lokal baru mulai kosong.
const outletKey = async () => ((await activeAccount()) ? 'localOutlet' : 'demoOutletStore')
const addonKey = async () => ((await activeAccount()) ? 'localAddons' : 'demoAddonsStore')
const addonGroupKey = async () => ((await activeAccount()) ? 'localAddonGroups' : 'demoAddonGroupsStore')
const discountKey = async () => ((await activeAccount()) ? 'localDiscounts' : 'demoDiscountsStore')

async function serverOutlet(): Promise<OutletProfile> {
  const row = await db.kv.get(await outletKey())
  if (row) return row.value as OutletProfile
  const acc = await activeAccount()
  if (!acc) return demoOutletProfile
  // Akun lokal dari versi sebelumnya: identitas masih tersimpan di pengaturan struk.
  const old = (await db.kv.get(await settingsKey()))?.value as { name?: string; address?: string; contact?: string; npwp?: string } | undefined
  return { ...defaultOutletProfile(old?.name || acc.tenant.name), address: old?.address ?? '', social: old?.contact ?? '', npwp: old?.npwp ?? '' }
}
async function serverAddons(): Promise<SharedAddon[]> {
  const row = await db.kv.get(await addonKey())
  if (row) return row.value as SharedAddon[]
  return (await activeAccount()) ? [] : demoSharedAddons
}
async function serverAddonGroups(): Promise<AddonGroup[]> {
  const row = await db.kv.get(await addonGroupKey())
  if (row) return row.value as AddonGroup[]
  return (await activeAccount()) ? [] : demoAddonGroups
}
async function serverDiscounts(): Promise<Discount[]> {
  const row = await db.kv.get(await discountKey())
  if (row) return row.value as Discount[]
  return (await activeAccount()) ? [] : demoDiscounts
}
const nextSort = (xs: { sort: number }[]) => Math.max(0, ...xs.map((x) => x.sort)) + 1

const taxKey = async () => ((await activeAccount()) ? 'localTaxRules' : 'demoTaxRules')
type StoredTaxRule = TaxRuleSave & { id: string }
const defaultDemoTax = (id: string, name: string, pct: number, active: boolean): StoredTaxRule => ({
  id, name, pct, nature: 'exclusive', active, isService: isServiceTaxName(name), appliesToAllItems: active, appliesToCustom: active, menuItemIds: [],
})
async function storedTaxRules(): Promise<StoredTaxRule[]> {
  const row = await db.kv.get(await taxKey())
  if (row) return row.value as StoredTaxRule[]
  return [defaultDemoTax('tax-pb1', 'PB1 (Pajak Restoran)', 10, true), defaultDemoTax('tax-service', 'Service', 5, true), defaultDemoTax('tax-ppn', 'PPN', 11, false)]
}
/** Bentuk yang dikirim server: productIds sudah diperluas. */
async function serverTaxRules(): Promise<TaxRule[]> {
  const menuIds = (await serverMenu()).filter((m) => !m.deleted).map((m) => m.id)
  return (await storedTaxRules()).map(({ appliesToCustom, menuItemIds, ...r }) => ({
    ...r,
    productIds: [...(r.appliesToAllItems ? menuIds : menuItemIds), ...(appliesToCustom ? [MANUAL_TAX_PRODUCT_ID] : [])],
  }))
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(String(r.result))
    r.onerror = () => reject(new Error('Logo gagal dibaca'))
    r.readAsDataURL(file)
  })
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

/** Sama dengan server: id unik, urutan tetap, semua harus add-on bersama yang hidup. */
async function liveAddonIds(ids: string[] = []): Promise<string[]> {
  const unique = [...new Set(ids)]
  const alive = new Set((await serverAddons()).filter((a) => !a.deleted).map((a) => a.id))
  if (unique.some((id) => !alive.has(id))) throw new Error('Add-on tidak ditemukan')
  return unique
}

async function liveAddonGroupIds(ids: string[] = []): Promise<string[]> {
  const unique = [...new Set(ids)]
  const alive = new Set((await serverAddonGroups()).filter((g) => !g.deleted).map((g) => g.id))
  if (unique.some((id) => !alive.has(id))) throw new Error('Kategori add-on tidak ditemukan')
  return unique
}
/** Sama dengan server: pilihan baru diberi id, batas hanya untuk pilih lebih dari satu. */
const normalizeAddonGroup = (g: AddonGroupInput) => ({
  name: g.name.trim(),
  required: g.required,
  multiple: g.multiple,
  maxSelect: g.multiple ? g.maxSelect : null,
  options: g.options.map((o) => ({ id: o.id ?? uuidv7(), name: o.name.trim(), price: o.price, available: o.available })),
})

// Member: di mode lokal kasir dan dashboard satu perangkat, jadi tabel members dipakai langsung
// sebagai data "server". Statistik dihitung dari transaksi seperti server (hanya yang sudah terkirim,
// karena tarik menambahkan sendiri transaksi yang belum terkirim).
const memberSettingsKey = async () => ((await activeAccount()) ? 'localMemberSettings' : 'demoMemberSettingsStore')
const DEMO_MEMBERS_SEEDED = 'demoMembersSeeded'

async function serverMemberSettings(): Promise<MemberSettings> {
  const parsed = memberSettingsSchema.safeParse((await db.kv.get(await memberSettingsKey()))?.value)
  return parsed.success ? parsed.data : defaultMemberSettings
}
async function seedDemoMembers() {
  if ((await activeAccount()) || (await db.kv.get(DEMO_MEMBERS_SEEDED))) return
  await db.members.bulkPut(demoMembers)
  await db.kv.put({ key: DEMO_MEMBERS_SEEDED, value: true })
}
function memberStats(m: Member, orders: PaidOrder[]): Member {
  // Order batal (void) tidak menambah poin maupun kunjungan.
  const mine = orders.filter((o) => o.member?.id === m.id && !o.voidedAt)
  return {
    ...m,
    points: mine.reduce((s, o) => s + (o.pointsEarned ?? 0) - (o.pointsRedeemed ?? 0), 0),
    visitCount: mine.length,
    totalSpent: mine.reduce((s, o) => s + o.total - o.tax, 0),
    lastVisitAt: mine.map((o) => o.paidAt).sort().at(-1) ?? null,
  }
}
async function serverMembers(includeDeleted = false): Promise<Member[]> {
  await seedDemoMembers()
  const orders = await db.orders.toArray()
  const list = (await db.members.toArray()).filter((m) => includeDeleted || !m.deleted)
  return list.map((m) => memberStats(m, orders)).sort((a, b) => a.name.localeCompare(b.name))
}
async function assertPhoneFree(phone: string, exceptId?: string) {
  const other = (await db.members.where('phone').equals(phone).toArray()).find((m) => !m.deleted && m.id !== exceptId)
  if (other) throw new Error(`No HP sudah terdaftar atas nama ${other.name}`)
}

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
      outletProfile: await serverOutlet(),
      addons: await serverAddons(),
      addonGroups: await serverAddonGroups(),
      discounts: await serverDiscounts(),
      taxRules: await serverTaxRules(),
      members: await (async () => {
        await seedDemoMembers()
        const sent = (await db.orders.toArray()).filter((o) => o.syncStatus === 'sent')
        return (await db.members.toArray()).map((m) => memberStats(m, sent))
      })(),
      memberSettings: await serverMemberSettings(),
    }
  }
  async push(entries: OutboxEntry[]) {
    await wait(400)
    if (!navigator.onLine) throw new Error('Offline')
    await db.kv.put({ key: LAST_SYNC_KEY, value: new Date().toISOString() })
    return entries.map((e) => ({ id: e.id, status: 'ok' as const }))
  }
}

/** Transaksi lokal dalam bentuk respons GET /orders/:id (mode lokal/demo). */
function toTransactionDetail(o: PaidOrder): TransactionDetail {
  const events: OrderEvent[] = o.voidedAt
    ? [{ id: `void-${o.id}`, type: 'void', amount: o.total, reason: o.voidReason ?? '', approvedBy: o.voidedBy ?? null, approvedByName: o.voidedByName ?? null, source: 'dashboard', createdAt: o.voidedAt }]
    : []
  return {
    order: {
      id: o.id,
      number: o.number,
      status: o.voidedAt ? 'voided' : 'paid',
      total: o.total,
      subtotal: o.subtotal,
      discount: o.discount,
      pointsRedeemed: o.pointsRedeemed ?? 0,
      pointsDiscount: o.pointsDiscount ?? 0,
      serviceCharge: o.serviceCharge,
      tax: o.tax,
      rounding: o.rounding,
      orderType: o.orderType,
      table: o.table,
      memberName: o.member?.name ?? null,
      deviceCode: o.number.split('-')[0] ?? '',
      employeeName: o.employeeName,
      flags: [],
      paidAt: o.paidAt,
    },
    items: o.lines.map((l) => ({ id: l.id, name: l.name, qty: l.qty, lineTotal: lineTotal(l), note: l.note })),
    payments: o.payments.map((p) => ({ id: p.id, method: p.method, amount: p.amount, reference: p.reference })),
    events,
  }
}

export class DemoAdminRepository implements AdminRepository {
  async transactions(from: string, to: string, page: number) {
    const all = (await db.orders.orderBy('paidAt').reverse().toArray()).filter((o) => {
      const d = isoDate(new Date(o.paidAt))
      return d >= from && d <= to
    })
    const limit = 100
    const items: TransactionRow[] = all.slice((page - 1) * limit, page * limit).map((o) => {
      const d = toTransactionDetail(o).order
      return { id: o.id, number: o.number, deviceCode: d.deviceCode, employeeName: o.employeeName, orderType: o.orderType, table: o.table, memberName: d.memberName, total: o.total, status: d.status, flags: [], paidAt: o.paidAt }
    })
    return { items, page, limit, total: all.length }
  }
  async transactionDetail(id: string) {
    const o = await db.orders.get(id)
    if (!o) throw new Error('Transaksi tidak ditemukan')
    return toTransactionDetail(o)
  }
  async voidTransaction(id: string, input: { reason: string; approvedBy: string }) {
    const o = await db.orders.get(id)
    if (!o) throw new Error('Transaksi tidak ditemukan')
    if (o.voidedAt) throw new Error('Order sudah dibatalkan')
    const approver = (await serverEmployees()).find((e) => e.id === input.approvedBy)
    if (!approver || !approver.active || approver.role === 'kasir') throw new Error('Batal dan refund hanya boleh disetujui pemilik atau supervisor aktif')
    await db.orders.update(id, { voidedAt: new Date().toISOString(), voidReason: input.reason, voidedBy: approver.id, voidedByName: approver.name })
    return toTransactionDetail((await db.orders.get(id))!)
  }
  async dashboard(from: string, to: string) {
    const orders = (await db.orders.toArray()).filter((o) => !o.voidedAt)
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
    if (list.filter((e) => e.active).length >= MAX_ACTIVE_EMPLOYEES) {
      throw new Error(`Satu akun maksimal ${MAX_ACTIVE_EMPLOYEES} karyawan aktif. Nonaktifkan salah satu dulu.`)
    }
    const salt = randomSaltHex()
    const e: Employee = { id: uuidv7(), name: input.name, role: input.role, pinSalt: salt, pinHash: await hashPin(input.pin, salt), active: true }
    await db.kv.put({ key: await empKey(), value: [...list, e] })
    return e
  }
  async updateEmployee(id: string, patch: Partial<EmployeeInput> & { active?: boolean }) {
    const list = await serverEmployees()
    const target = list.find((e) => e.id === id)
    if (patch.active && target && !target.active && list.filter((e) => e.active).length >= MAX_ACTIVE_EMPLOYEES) {
      throw new Error(`Satu akun maksimal ${MAX_ACTIVE_EMPLOYEES} karyawan aktif. Nonaktifkan salah satu dulu.`)
    }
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
    const item: MenuItem = { id: uuidv7(), ...input, addons: withAddonIds(input.addons), addonIds: await liveAddonIds(input.addonIds), addonGroupIds: await liveAddonGroupIds(input.addonGroupIds), deleted: false }
    await db.kv.put({ key: await menuKey(), value: [...list, item] })
    return item
  }
  async updateMenuItem(id: string, patch: Partial<MenuItemInput>) {
    const list = await serverMenu()
    const cur = list.find((m) => m.id === id && !m.deleted)
    if (!cur) throw new Error('Menu tidak ditemukan')
    const next: MenuItem = {
      ...cur,
      ...patch,
      addons: patch.addons ? withAddonIds(patch.addons) : cur.addons,
      addonIds: patch.addonIds ? await liveAddonIds(patch.addonIds) : (cur.addonIds ?? []),
      addonGroupIds: patch.addonGroupIds ? await liveAddonGroupIds(patch.addonGroupIds) : (cur.addonGroupIds ?? []),
    }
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
  async openBillCount() {
    return null
  }
  async savePaymentSettings(s: PaymentSettings) {
    const clean = normalizePaymentSettings(s)
    await db.kv.put({ key: await paymentKey(), value: clean })
    return clean
  }
  async outletProfile() {
    return serverOutlet()
  }
  async saveOutletProfile(p: OutletProfile) {
    const clean = normalizeOutletProfile(p)
    if (!clean.name) throw new Error('Nama outlet wajib diisi')
    await db.kv.put({ key: await outletKey(), value: clean })
    // Nama outlet = nama kafe (sama dengan server).
    const acc = await activeAccount()
    if (acc) await db.kv.put({ key: ACCOUNT_KEY, value: { ...acc, tenant: { ...acc.tenant, name: clean.name } } })
    return clean
  }
  async uploadLogo(file: File) {
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) throw new Error('Logo harus PNG, JPEG, atau WebP')
    if (file.size > 512 * 1024) throw new Error('Logo maksimal 512 KB')
    const logoUrl = await fileToDataUrl(file)
    await db.kv.put({ key: await outletKey(), value: { ...(await serverOutlet()), logoUrl } })
    return logoUrl
  }
  async sharedAddons() {
    return (await serverAddons()).filter((a) => !a.deleted).sort((a, b) => a.sort - b.sort)
  }
  async createSharedAddon(input: SharedAddonInput) {
    const list = await serverAddons()
    const a: SharedAddon = { id: uuidv7(), name: input.name.trim(), price: input.price, available: input.available, sort: nextSort(list), deleted: false }
    await db.kv.put({ key: await addonKey(), value: [...list, a] })
    return a
  }
  async updateSharedAddon(id: string, patch: Partial<SharedAddonInput> & { sort?: number }) {
    const list = await serverAddons()
    const cur = list.find((a) => a.id === id && !a.deleted)
    if (!cur) throw new Error('Add-on tidak ditemukan')
    const next = { ...cur, ...patch, name: patch.name?.trim() ?? cur.name }
    await db.kv.put({ key: await addonKey(), value: list.map((a) => (a.id === id ? next : a)) })
    return next
  }
  async deleteSharedAddon(id: string) {
    const list = await serverAddons()
    await db.kv.put({ key: await addonKey(), value: list.map((a) => (a.id === id ? { ...a, deleted: true } : a)) })
  }
  async taxRules() {
    return serverTaxRules()
  }
  async createTaxRule(input: TaxRuleSave) {
    const id = uuidv7()
    await db.kv.put({ key: await taxKey(), value: [...(await storedTaxRules()), { ...input, id }] })
    return (await serverTaxRules()).find((r) => r.id === id)!
  }
  async updateTaxRule(id: string, patch: Partial<TaxRuleSave>) {
    const list = await storedTaxRules()
    if (!list.some((r) => r.id === id)) throw new Error('Pajak tidak ditemukan')
    await db.kv.put({ key: await taxKey(), value: list.map((r) => (r.id === id ? { ...r, ...patch } : r)) })
    return (await serverTaxRules()).find((r) => r.id === id)!
  }
  async deleteTaxRule(id: string) {
    await db.kv.put({ key: await taxKey(), value: (await storedTaxRules()).filter((r) => r.id !== id) })
  }
  async addonGroups() {
    return (await serverAddonGroups()).filter((g) => !g.deleted).sort((a, b) => a.sort - b.sort)
  }
  async createAddonGroup(input: AddonGroupInput) {
    const list = await serverAddonGroups()
    const g: AddonGroup = { id: uuidv7(), ...normalizeAddonGroup(input), sort: nextSort(list), deleted: false }
    await db.kv.put({ key: await addonGroupKey(), value: [...list, g] })
    return g
  }
  async updateAddonGroup(id: string, patch: Partial<AddonGroupInput> & { sort?: number }) {
    const list = await serverAddonGroups()
    const cur = list.find((g) => g.id === id && !g.deleted)
    if (!cur) throw new Error('Kategori add-on tidak ditemukan')
    const next: AddonGroup = { ...cur, ...normalizeAddonGroup({ ...cur, ...patch }), sort: patch.sort ?? cur.sort }
    await db.kv.put({ key: await addonGroupKey(), value: list.map((g) => (g.id === id ? next : g)) })
    return next
  }
  async deleteAddonGroup(id: string) {
    const list = await serverAddonGroups()
    await db.kv.put({ key: await addonGroupKey(), value: list.map((g) => (g.id === id ? { ...g, deleted: true } : g)) })
  }
  async discounts() {
    return (await serverDiscounts()).filter((d) => !d.deleted).sort((a, b) => a.sort - b.sort)
  }
  async createDiscount(input: DiscountInput) {
    const list = await serverDiscounts()
    const d: Discount = { id: uuidv7(), ...input, name: input.name.trim(), maxAmount: input.kind === 'percent' ? input.maxAmount : null, sort: nextSort(list), deleted: false }
    await db.kv.put({ key: await discountKey(), value: [...list, d] })
    return d
  }
  async updateDiscount(id: string, patch: Partial<DiscountInput>) {
    const list = await serverDiscounts()
    const cur = list.find((d) => d.id === id && !d.deleted)
    if (!cur) throw new Error('Diskon tidak ditemukan')
    const merged = { ...cur, ...patch, name: patch.name?.trim() ?? cur.name }
    const next = { ...merged, maxAmount: merged.kind === 'percent' ? merged.maxAmount : null }
    await db.kv.put({ key: await discountKey(), value: list.map((d) => (d.id === id ? next : d)) })
    return next
  }
  async deleteDiscount(id: string) {
    const list = await serverDiscounts()
    await db.kv.put({ key: await discountKey(), value: list.map((d) => (d.id === id ? { ...d, deleted: true } : d)) })
  }
  async members(q?: string) {
    const all = await serverMembers()
    return q?.trim() ? searchMembers(all, q, 1000) : all
  }
  async memberDetail(id: string) {
    const member = (await serverMembers()).find((m) => m.id === id)
    if (!member) throw new Error('Member tidak ditemukan')
    const orders = (await db.orders.toArray())
      .filter((o) => o.member?.id === id)
      .sort((a, b) => b.paidAt.localeCompare(a.paidAt))
      .slice(0, 50)
      .map((o): MemberOrder => ({
        id: o.id,
        number: o.number,
        paidAt: o.paidAt,
        total: o.total,
        pointsEarned: o.pointsEarned ?? 0,
        pointsRedeemed: o.pointsRedeemed ?? 0,
        itemCount: o.lines.reduce((s, l) => s + l.qty, 0),
        voided: !!o.voidedAt,
        refunded: 0,
      }))
    return { member, orders }
  }
  async createMember(input: MemberInput) {
    await assertPhoneFree(input.phone)
    const m: Member = { id: uuidv7(), ...input, points: 0, visitCount: 0, totalSpent: 0, lastVisitAt: null, joinedAt: new Date().toISOString(), deleted: false }
    await db.members.add(m)
    return m
  }
  async updateMember(id: string, patch: Partial<MemberInput>) {
    const cur = await db.members.get(id)
    if (!cur || cur.deleted) throw new Error('Member tidak ditemukan')
    if (patch.phone && patch.phone !== cur.phone) await assertPhoneFree(patch.phone, id)
    await db.members.update(id, patch)
    return (await serverMembers()).find((m) => m.id === id)!
  }
  async deleteMember(id: string) {
    await db.members.update(id, { deleted: true })
  }
  async memberSettings() {
    return serverMemberSettings()
  }
  async saveMemberSettings(s: MemberSettings) {
    await db.kv.put({ key: await memberSettingsKey(), value: s })
    // Satu perangkat: salinan kasir langsung ikut.
    await db.kv.put({ key: MEMBER_SETTINGS_KEY, value: s })
    return s
  }
}
