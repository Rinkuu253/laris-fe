import { z } from 'zod'
import { http } from '../api/http'
import { parseResponse } from '../api/parse'
import { addonGroupSchema, categorySchema, menuItemSchema, sharedAddonSchema } from '@/domain/entities/menu'
import { discountSchema } from '@/domain/entities/discount'
import { defaultMemberSettings, memberSchema, memberSettingsSchema } from '@/domain/entities/member'
import { defaultOutletProfile, outletProfileSchema } from '@/domain/entities/outlet-profile'
import { employeeSchema } from '@/domain/entities/employee'
import { receiptSettingsSchema } from '@/domain/entities/receipt-settings'
import { tenantSchema } from '@/domain/entities/auth'
import { diningTableSchema } from '@/domain/entities/table'
import { taxRuleSchema } from '@/domain/entities/tax'
import { channelSchema, orderLineSchema, orderTypeSchema } from '@/domain/entities/order'
import { appliedDiscountSchema } from '@/domain/entities/discount'
import { roleSchema } from '@/domain/entities/employee'
import { defaultPaymentSettings, paymentSettingsSchema } from '@/domain/entities/payment-settings'
import type { OutboxEntry, PullResult, PushResult } from '@/domain/entities/sync'
import type { SyncGateway } from '@/domain/repositories'

const pullSchema = z.object({
  cursor: z.string(),
  serverTime: z.string(),
  tenant: tenantSchema,
  device: z.object({ code: z.string() }).optional(),
  categories: z.array(categorySchema),
  menuItems: z.array(menuItemSchema),
  employees: z.array(employeeSchema),
  receiptSettings: receiptSettingsSchema,
  // Server lama belum mengirim dua field ini.
  tables: z.array(diningTableSchema).default([]),
  paymentSettings: paymentSettingsSchema.default(defaultPaymentSettings),
  // Profil outlet, add-on bersama, dan diskon (backend migrasi 0003).
  outletProfile: outletProfileSchema.optional(),
  addons: z.array(sharedAddonSchema).default([]),
  discounts: z.array(discountSchema).default([]),
  // Kategori add-on (backend migrasi 0010).
  addonGroups: z.array(addonGroupSchema).default([]),
  // Member (backend migrasi 0004).
  members: z.array(memberSchema).default([]),
  memberSettings: memberSettingsSchema.default(defaultMemberSettings),
  voidedOrders: z.array(z.object({ orderId: z.string(), voidedAt: z.string(), reason: z.string() })).default([]),
  // Server lama tidak mengirim tiga field ini: biarkan kosong supaya data di perangkat tidak ditimpa.
  taxRules: z.array(taxRuleSchema).optional(),
  savedOrders: z
    .array(
      z.object({
        id: z.string(),
        customerName: z.string(),
        isMember: z.boolean().default(false),
        savedAt: z.string(),
        lines: z.array(orderLineSchema),
        orderType: orderTypeSchema,
        channel: channelSchema.nullable().default(null),
        table: z.string().nullable().default(null),
        orderDiscount: appliedDiscountSchema.nullable().default(null),
        member: z.object({ id: z.string(), name: z.string(), phone: z.string() }).nullable().default(null),
        status: z.enum(['open', 'loaded', 'deleted']),
      }),
    )
    .optional(),
  // Open bill (backend migrasi 0011).
  bills: z
    .array(
      z.object({
        id: z.string(),
        customerName: z.string(),
        openedAt: z.string(),
        orderType: z.enum(['dine_in', 'take_away']),
        table: z.string().nullable().default(null),
        lines: z.array(orderLineSchema),
        orderDiscount: appliedDiscountSchema.nullable().default(null),
        member: z.object({ id: z.string(), name: z.string(), phone: z.string() }).nullable().default(null),
        status: z.enum(['open', 'paid', 'cancelled']),
      }),
    )
    .optional(),
  attendances: z
    .array(
      z.object({
        id: z.string(),
        employeeId: z.string(),
        employeeName: z.string(),
        role: roleSchema,
        businessDate: z.string(),
        clockInAt: z.string(),
        clockOutAt: z.string().nullable(),
      }),
    )
    .optional(),
  // Lanjutan nomor struk dan transaksi yang ditolak (server sejak 2026-12-23).
  receiptSequences: z.array(z.object({ date: z.string(), seq: z.number().int() })).default([]),
  rejectedEntries: z.array(z.object({ id: z.string(), reason: z.string().nullable() })).default([]),
})

const pushSchema = z.object({
  results: z.array(
    z.object({ id: z.string(), status: z.enum(['ok', 'duplicate', 'conflict', 'rejected']), reason: z.string().optional(), number: z.string().optional() }),
  ),
})

export class SyncApiGateway implements SyncGateway {
  async pull(since: string | null): Promise<PullResult> {
    const { data } = await http.get('/sync/pull', { params: since ? { since } : {}, authMode: 'device' })
    const r = parseResponse(pullSchema, data, 'sync pull')
    return { ...r, outletProfile: r.outletProfile ?? defaultOutletProfile(r.tenant.name) }
  }
  async push(entries: OutboxEntry[]): Promise<PushResult[]> {
    const body = { entries: entries.map(({ id, type, entityId, payload, createdAt }) => ({ id, type, entityId, payload, createdAt })) }
    const { data } = await http.post('/sync/push', body, { authMode: 'device' })
    return parseResponse(pushSchema, data, 'sync push').results
  }
}
