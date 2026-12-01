import { z } from 'zod'
import { http } from '../api/http'
import { parseResponse } from '../api/parse'
import { employeeSchema, type EmployeeInput } from '@/domain/entities/employee'

// GET /employees tidak mengirim pinHash/pinSalt (hanya ada di /sync/pull).
const adminEmployeeSchema = employeeSchema.extend({ pinHash: employeeSchema.shape.pinHash.default(''), pinSalt: employeeSchema.shape.pinSalt.default('') })
import { receiptSettingsSchema, type ReceiptSettings } from '@/domain/entities/receipt-settings'
import type { DashboardSummary } from '@/domain/entities/dashboard'
import type { AdminRepository } from '@/domain/repositories'
import { categorySchema, menuItemSchema, type CategoryInput, type MenuItemInput } from '@/domain/entities/menu'

const summarySchema = z.object({
  omzet: z.number(),
  trxCount: z.number(),
  avgTicket: z.number(),
  customAmount: z.number(),
  customShare: z.number(),
  deltaPct: z.number().nullable().default(null),
  daily: z.array(z.object({ date: z.string(), omzet: z.number() })),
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
  }),
  unsyncedDevices: z.array(z.object({ code: z.string(), lastSyncAt: z.string().nullable() })).default([]),
})

export class AdminApiRepository implements AdminRepository {
  async dashboard(from: string, to: string): Promise<DashboardSummary> {
    const { data } = await http.get('/dashboard/summary', { params: { from, to } })
    return parseResponse(summarySchema, data, 'dashboard')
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
}
