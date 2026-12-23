import { z } from 'zod'
import { http } from '../api/http'
import { parseResponse } from '../api/parse'
import { employeeSchema, type EmployeeInput } from '@/domain/entities/employee'

// GET /employees tidak mengirim pinHash/pinSalt (hanya ada di /sync/pull).
const adminEmployeeSchema = employeeSchema.extend({ pinHash: employeeSchema.shape.pinHash.default(''), pinSalt: employeeSchema.shape.pinSalt.default('') })
import { receiptSettingsSchema, type ReceiptSettings } from '@/domain/entities/receipt-settings'
import type { DashboardSummary } from '@/domain/entities/dashboard'
import type { AdminRepository } from '@/domain/repositories'
import { transactionDetailSchema, transactionPageSchema } from '@/domain/entities/transaction'
import { diningTableSchema, type TableInput } from '@/domain/entities/table'
import { paymentSettingsSchema, type PaymentSettings } from '@/domain/entities/payment-settings'
import { AppError, isAppError } from '@/core/lib/result'
import { addonGroupSchema, categorySchema, menuItemSchema, sharedAddonSchema, type AddonGroupInput, type CategoryInput, type MenuItemInput, type SharedAddonInput } from '@/domain/entities/menu'
import { discountSchema, type DiscountInput } from '@/domain/entities/discount'
import { taxRuleSchema, type TaxRuleSave } from '@/domain/entities/tax'
import { outletProfileSchema, type OutletProfile } from '@/domain/entities/outlet-profile'
import { memberOrderSchema, memberSchema, memberSettingsSchema, type MemberInput, type MemberSettings } from '@/domain/entities/member'

const summarySchema = z.object({
  omzet: z.number(),
  trxCount: z.number(),
  avgTicket: z.number(),
  customAmount: z.number(),
  customShare: z.number(),
  deltaPct: z.number().nullable().default(null),
  daily: z.array(z.object({ date: z.string(), omzet: z.number() })),
  itemsSold: z.number().optional(),
  hourly: z.array(z.object({ hour: z.number(), omzet: z.number(), count: z.number() })).optional(),
  topItems: z.array(z.object({ name: z.string(), qty: z.number(), omzet: z.number(), isCustom: z.boolean() })),
  heatmap: z.array(z.object({ dow: z.number(), hour: z.number(), count: z.number() })),
  payments: z.array(z.object({ method: z.enum(['cash', 'qris', 'edc', 'ojol']), amount: z.number(), count: z.number() })),
  channels: z.array(z.object({ channel: z.enum(['gofood', 'grabfood', 'shopeefood']), amount: z.number(), count: z.number() })).default([]),
  review: z.object({
    customCount: z.number(),
    customAmount: z.number(),
    priceChangedCount: z.number(),
    priceChangedDiff: z.number(),
    voidCount: z.number(),
    voidAmount: z.number(),
    discountTotal: z.number().default(0),
  }),
  unsyncedDevices: z.array(z.object({ code: z.string(), lastSyncAt: z.string().nullable() })).default([]),
})

/** Pesan server dibuat dinamis; samakan dengan pesan mode lokal supaya bisa diterjemahkan. */
const tableErrors = (e: unknown): never => {
  if (isAppError(e) && e.code === 'TABLE_NAME_TAKEN') throw new AppError(e.code, 'Nama meja sudah dipakai', { status: e.status })
  if (isAppError(e) && e.code === 'NOT_FOUND') throw new AppError(e.code, 'Meja tidak ditemukan', { status: e.status })
  throw e
}

const memberErrors = (e: unknown): never => {
  if (isAppError(e) && e.code === 'MEMBER_PHONE_TAKEN') throw new AppError(e.code, 'No HP sudah dipakai member lain', { status: e.status })
  if (isAppError(e) && e.code === 'INVALID_PHONE') throw new AppError(e.code, 'No HP tidak valid', { status: e.status })
  if (isAppError(e) && e.code === 'NOT_FOUND') throw new AppError(e.code, 'Member tidak ditemukan', { status: e.status })
  throw e
}

export class AdminApiRepository implements AdminRepository {
  async dashboard(from: string, to: string): Promise<DashboardSummary> {
    const { data } = await http.get('/dashboard/summary', { params: { from, to } })
    return parseResponse(summarySchema, data, 'dashboard')
  }
  async transactions(from: string, to: string, page: number) {
    const { data } = await http.get('/orders', { params: { from, to, page, limit: 100 } })
    return parseResponse(transactionPageSchema, data, 'transaksi')
  }
  async transactionDetail(id: string) {
    const { data } = await http.get(`/orders/${id}`)
    return parseResponse(transactionDetailSchema, data, 'detail transaksi')
  }
  async voidTransaction(id: string, input: { reason: string; approvedBy: string }) {
    const { data } = await http.post(`/orders/${id}/void`, input)
    return parseResponse(transactionDetailSchema, data, 'batal transaksi')
  }
  async employees() {
    const { data } = await http.get('/employees')
    return parseResponse(z.array(adminEmployeeSchema), data, 'karyawan')
  }
  async createEmployee(input: EmployeeInput) {
    const { data } = await http.post('/employees', input)
    return parseResponse(adminEmployeeSchema, data, 'karyawan')
  }
  async updateEmployee(id: string, patch: Partial<EmployeeInput> & { active?: boolean }) {
    const { data } = await http.patch(`/employees/${id}`, patch)
    return parseResponse(adminEmployeeSchema, data, 'karyawan')
  }
  async receiptSettings() {
    const { data } = await http.get('/settings/receipt')
    return parseResponse(receiptSettingsSchema, data, 'pengaturan struk')
  }
  async saveReceiptSettings(s: ReceiptSettings) {
    const { data } = await http.put('/settings/receipt', s)
    return parseResponse(receiptSettingsSchema, data, 'pengaturan struk')
  }
  async categories() {
    const { data } = await http.get('/categories')
    return parseResponse(z.array(categorySchema), data, 'kategori').filter((c) => !c.deleted)
  }
  async createCategory(input: CategoryInput) {
    const { data } = await http.post('/categories', input)
    return parseResponse(categorySchema, data, 'kategori')
  }
  async updateCategory(id: string, patch: Partial<CategoryInput>) {
    const { data } = await http.patch(`/categories/${id}`, patch)
    return parseResponse(categorySchema, data, 'kategori')
  }
  async deleteCategory(id: string) {
    await http.delete(`/categories/${id}`)
  }
  async menuItems() {
    const { data } = await http.get('/menu-items')
    return parseResponse(z.array(menuItemSchema), data, 'menu').filter((m) => !m.deleted)
  }
  async createMenuItem(input: MenuItemInput) {
    const { data } = await http.post('/menu-items', input)
    return parseResponse(menuItemSchema, data, 'menu')
  }
  async updateMenuItem(id: string, patch: Partial<MenuItemInput>) {
    const { data } = await http.patch(`/menu-items/${id}`, patch)
    return parseResponse(menuItemSchema, data, 'menu')
  }
  async deleteMenuItem(id: string) {
    await http.delete(`/menu-items/${id}`)
  }
  async tables() {
    const { data } = await http.get('/tables')
    return parseResponse(z.array(diningTableSchema), data, 'meja').filter((t) => !t.deleted)
  }
  async createTable(input: TableInput) {
    const { data } = await http.post('/tables', input).catch(tableErrors)
    return parseResponse(diningTableSchema, data, 'meja')
  }
  async updateTable(id: string, patch: Partial<TableInput> & { sort?: number }) {
    const { data } = await http.patch(`/tables/${id}`, patch).catch(tableErrors)
    return parseResponse(diningTableSchema, data, 'meja')
  }
  async deleteTable(id: string) {
    await http.delete(`/tables/${id}`).catch(tableErrors)
  }
  async paymentSettings() {
    const { data } = await http.get('/settings/payment')
    return parseResponse(paymentSettingsSchema, data, 'pengaturan pembayaran')
  }
  async openBillCount() {
    const { data } = await http.get('/bills', { params: { status: 'open' } })
    return parseResponse(z.array(z.object({ id: z.string() })), data, 'open bill').length
  }
  async savePaymentSettings(s: PaymentSettings) {
    const { data } = await http.put('/settings/payment', s)
    return parseResponse(paymentSettingsSchema, data, 'pengaturan pembayaran')
  }
  async outletProfile() {
    const { data } = await http.get('/settings/outlet')
    return parseResponse(outletProfileSchema, data, 'profil outlet')
  }
  async saveOutletProfile(p: OutletProfile) {
    const { data } = await http.put('/settings/outlet', p)
    return parseResponse(outletProfileSchema, data, 'profil outlet')
  }
  async uploadLogo(file: File) {
    const form = new FormData()
    form.append('file', file)
    // Content-Type bawaan klien JSON; multipart membuat axios mengirim FormData apa adanya (boundary otomatis).
    const { data } = await http.post('/settings/outlet/logo', form, { headers: { 'Content-Type': 'multipart/form-data' } })
    return parseResponse(z.object({ logoUrl: z.string() }), data, 'logo').logoUrl
  }
  async sharedAddons() {
    const { data } = await http.get('/addons')
    return parseResponse(z.array(sharedAddonSchema), data, 'add-on').filter((a) => !a.deleted)
  }
  async createSharedAddon(input: SharedAddonInput) {
    const { data } = await http.post('/addons', input)
    return parseResponse(sharedAddonSchema, data, 'add-on')
  }
  async updateSharedAddon(id: string, patch: Partial<SharedAddonInput> & { sort?: number }) {
    const { data } = await http.patch(`/addons/${id}`, patch)
    return parseResponse(sharedAddonSchema, data, 'add-on')
  }
  async deleteSharedAddon(id: string) {
    await http.delete(`/addons/${id}`)
  }
  async taxRules() {
    const { data } = await http.get('/tax-rules')
    return parseResponse(z.array(taxRuleSchema), data, 'pajak')
  }
  async createTaxRule(input: TaxRuleSave) {
    const { data } = await http.post('/tax-rules', input)
    return parseResponse(taxRuleSchema, data, 'pajak')
  }
  async updateTaxRule(id: string, patch: Partial<TaxRuleSave>) {
    const { data } = await http.patch(`/tax-rules/${id}`, patch)
    return parseResponse(taxRuleSchema, data, 'pajak')
  }
  async deleteTaxRule(id: string) {
    await http.delete(`/tax-rules/${id}`)
  }
  async addonGroups() {
    // Backend sebelum migrasi 0010 belum punya endpoint ini: halaman Menu dan Add-on tetap harus terbuka.
    const { data } = await http.get('/addon-groups').catch((e: unknown) => {
      if (isAppError(e) && e.status === 404) return { data: [] }
      throw e
    })
    return parseResponse(z.array(addonGroupSchema), data, 'kategori add-on').filter((g) => !g.deleted)
  }
  async createAddonGroup(input: AddonGroupInput) {
    const { data } = await http.post('/addon-groups', input)
    return parseResponse(addonGroupSchema, data, 'kategori add-on')
  }
  async updateAddonGroup(id: string, patch: Partial<AddonGroupInput> & { sort?: number }) {
    const { data } = await http.patch(`/addon-groups/${id}`, patch)
    return parseResponse(addonGroupSchema, data, 'kategori add-on')
  }
  async deleteAddonGroup(id: string) {
    await http.delete(`/addon-groups/${id}`)
  }
  async discounts() {
    const { data } = await http.get('/discounts')
    return parseResponse(z.array(discountSchema), data, 'diskon').filter((d) => !d.deleted)
  }
  async createDiscount(input: DiscountInput) {
    const { data } = await http.post('/discounts', input)
    return parseResponse(discountSchema, data, 'diskon')
  }
  async updateDiscount(id: string, patch: Partial<DiscountInput>) {
    const { data } = await http.patch(`/discounts/${id}`, patch)
    return parseResponse(discountSchema, data, 'diskon')
  }
  async deleteDiscount(id: string) {
    await http.delete(`/discounts/${id}`)
  }
  async members(q?: string) {
    const { data } = await http.get('/members', { params: q?.trim() ? { q: q.trim() } : {} })
    return parseResponse(z.array(memberSchema), data, 'member')
  }
  async memberDetail(id: string) {
    const { data } = await http.get(`/members/${id}`).catch(memberErrors)
    return parseResponse(z.object({ member: memberSchema, orders: z.array(memberOrderSchema) }), data, 'member')
  }
  async createMember(input: MemberInput) {
    const { data } = await http.post('/members', input).catch(memberErrors)
    return parseResponse(memberSchema, data, 'member')
  }
  async updateMember(id: string, patch: Partial<MemberInput>) {
    const { data } = await http.patch(`/members/${id}`, patch).catch(memberErrors)
    return parseResponse(memberSchema, data, 'member')
  }
  async deleteMember(id: string) {
    await http.delete(`/members/${id}`).catch(memberErrors)
  }
  async memberSettings() {
    const { data } = await http.get('/settings/member')
    return parseResponse(memberSettingsSchema, data, 'pengaturan member')
  }
  async saveMemberSettings(s: MemberSettings) {
    const { data } = await http.put('/settings/member', s)
    return parseResponse(memberSettingsSchema, data, 'pengaturan member')
  }
}
