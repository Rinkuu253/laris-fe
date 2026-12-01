import { db } from '../db/database'
import { defaultReceiptSettings, receiptSettingsSchema, type ReceiptSettings } from '@/domain/entities/receipt-settings'
import type { CatalogRepository } from '@/domain/repositories'
import type { PullResult } from '@/domain/entities/sync'
import { pickableTables } from '@/domain/entities/table'
import { defaultPaymentSettings, paymentSettingsSchema, type PaymentSettings } from '@/domain/entities/payment-settings'

const SETTINGS_KEY = 'receiptSettings'
const PAYMENT_KEY = 'paymentSettings'
export const CURSOR_KEY = 'syncCursor'

/** Salinan lokal data master. Kasir hanya membaca; server sumber kebenaran. */
export class CatalogLocalRepository implements CatalogRepository {
  async categories() {
    return (await db.categories.orderBy('sort').toArray()).filter((c) => !c.deleted)
  }
  async menuItems() {
    return (await db.menuItems.orderBy('name').toArray()).filter((m) => !m.deleted)
  }
  async employees() {
    return (await db.employees.orderBy('name').toArray()).filter((e) => e.active)
  }
  async receiptSettings(): Promise<ReceiptSettings> {
    const row = await db.kv.get(SETTINGS_KEY)
    const parsed = receiptSettingsSchema.safeParse(row?.value)
    return parsed.success ? parsed.data : defaultReceiptSettings
  }
  /** Meja aktif untuk dipilih kasir. */
  async tables() {
    return pickableTables(await db.diningTables.toArray())
  }
  async paymentSettings(): Promise<PaymentSettings> {
    const row = await db.kv.get(PAYMENT_KEY)
    const parsed = paymentSettingsSchema.safeParse(row?.value)
    return parsed.success ? parsed.data : defaultPaymentSettings
  }
  async saveReceiptSettings(s: ReceiptSettings) {
    await db.kv.put({ key: SETTINGS_KEY, value: s })
  }
  async applyPull(r: PullResult) {
    await db.transaction('rw', [db.categories, db.menuItems, db.employees, db.diningTables, db.kv], async () => {
      const alive = <T extends { deleted?: boolean }>(xs: T[]) => xs.filter((x) => !x.deleted)
      const dead = <T extends { id: string; deleted?: boolean }>(xs: T[]) => xs.filter((x) => x.deleted).map((x) => x.id)
      await db.categories.bulkPut(alive(r.categories))
      await db.categories.bulkDelete(dead(r.categories))
      await db.menuItems.bulkPut(alive(r.menuItems))
      await db.menuItems.bulkDelete(dead(r.menuItems))
      await db.employees.bulkPut(r.employees)
      await db.diningTables.bulkPut(alive(r.tables))
      await db.diningTables.bulkDelete(dead(r.tables))
      await db.kv.put({ key: PAYMENT_KEY, value: r.paymentSettings })
      await db.kv.put({ key: SETTINGS_KEY, value: r.receiptSettings })
      await db.kv.put({ key: CURSOR_KEY, value: r.cursor })
      await db.kv.put({ key: 'tenant', value: r.tenant })
    })
  }
}
