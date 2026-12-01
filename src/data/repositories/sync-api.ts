import { z } from 'zod'
import { http } from '../api/http'
import { parseResponse } from '../api/parse'
import { categorySchema, menuItemSchema } from '@/domain/entities/menu'
import { employeeSchema } from '@/domain/entities/employee'
import { receiptSettingsSchema } from '@/domain/entities/receipt-settings'
import { tenantSchema } from '@/domain/entities/auth'
import { diningTableSchema } from '@/domain/entities/table'
import { defaultPaymentSettings, paymentSettingsSchema } from '@/domain/entities/payment-settings'
import type { OutboxEntry, PullResult, PushResult } from '@/domain/entities/sync'
import type { SyncGateway } from '@/domain/repositories'

const pullSchema = z.object({
  cursor: z.string(),
  serverTime: z.string(),
  tenant: tenantSchema,
  categories: z.array(categorySchema),
  menuItems: z.array(menuItemSchema),
  employees: z.array(employeeSchema),
  receiptSettings: receiptSettingsSchema,
  // Server lama belum mengirim dua field ini.
  tables: z.array(diningTableSchema).default([]),
  paymentSettings: paymentSettingsSchema.default(defaultPaymentSettings),
})

const pushSchema = z.object({
  results: z.array(
    z.object({ id: z.string(), status: z.enum(['ok', 'duplicate', 'conflict', 'rejected']), reason: z.string().optional() }),
  ),
})

export class SyncApiGateway implements SyncGateway {
  async pull(since: string | null): Promise<PullResult> {
    const { data } = await http.get('/sync/pull', { params: since ? { since } : {}, authMode: 'device' })
    return parseResponse(pullSchema, data, 'sync pull')
  }
  async push(entries: OutboxEntry[]): Promise<PushResult[]> {
    const body = { entries: entries.map(({ id, type, entityId, payload, createdAt }) => ({ id, type, entityId, payload, createdAt })) }
    const { data } = await http.post('/sync/push', body, { authMode: 'device' })
    return parseResponse(pushSchema, data, 'sync push').results
  }
}
