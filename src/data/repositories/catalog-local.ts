import { db } from '../db/database'
import { defaultReceiptSettings, receiptSettingsSchema, type ReceiptSettings } from '@/domain/entities/receipt-settings'
import type { CatalogRepository } from '@/domain/repositories'
import type { PullResult } from '@/domain/entities/sync'
import { pickableTables } from '@/domain/entities/table'
import { defaultPaymentSettings, paymentSettingsSchema, type PaymentSettings } from '@/domain/entities/payment-settings'
import { defaultOutletProfile, outletProfileSchema, type OutletProfile } from '@/domain/entities/outlet-profile'
import type { Tenant } from '@/domain/entities/auth'
import type { Member } from '@/domain/entities/member'
import { MEMBER_SETTINGS_KEY } from './member-local'

const SETTINGS_KEY = 'receiptSettings'
const PAYMENT_KEY = 'paymentSettings'
const OUTLET_KEY = 'outletProfile'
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
  /** Add-on bersama yang masih hidup (termasuk yang sedang tidak tersedia). */
  async sharedAddons() {
    return (await db.sharedAddons.orderBy('sort').toArray()).filter((a) => !a.deleted)
  }
  /** Kategori add-on yang masih hidup. */
  async addonGroups() {
    return (await db.addonGroups.orderBy('sort').toArray()).filter((g) => !g.deleted)
  }
  async discounts() {
    return (await db.discounts.orderBy('sort').toArray()).filter((d) => !d.deleted)
  }
  async outletProfile(): Promise<OutletProfile> {
    const row = await db.kv.get(OUTLET_KEY)
    const parsed = outletProfileSchema.safeParse(row?.value)
    if (parsed.success) return parsed.data
    // Salinan dari versi sebelum profil outlet: identitas masih ada di pengaturan struk.
    const old = (await db.kv.get(SETTINGS_KEY))?.value as { name?: string; address?: string; contact?: string; npwp?: string } | undefined
    const tenant = (await db.kv.get('tenant'))?.value as Tenant | undefined
    const base = defaultOutletProfile(old?.name || tenant?.name || undefined)
    return { ...base, address: old?.address ?? '', social: old?.contact ?? '', npwp: old?.npwp ?? '' }
  }
  async saveOutletProfile(p: OutletProfile) {
    await db.kv.put({ key: OUTLET_KEY, value: p })
  }
  async saveReceiptSettings(s: ReceiptSettings) {
    await db.kv.put({ key: SETTINGS_KEY, value: s })
  }
  async applyPull(r: PullResult) {
    // Order yang belum terkirim belum dihitung server: tambahkan lagi ke statistik member dari server.
    const pending = r.members.length ? (await db.orders.toArray()).filter((o) => o.member && o.syncStatus !== 'sent') : []
    const withPending = (m: Member): Member => {
      const mine = pending.filter((o) => o.member!.id === m.id)
      if (!mine.length) return m
      return {
        ...m,
        points: m.points + mine.reduce((s, o) => s + (o.pointsEarned ?? 0) - (o.pointsRedeemed ?? 0), 0),
        visitCount: m.visitCount + mine.length,
        totalSpent: m.totalSpent + mine.reduce((s, o) => s + o.total - o.tax, 0),
        lastVisitAt: mine.map((o) => o.paidAt).sort().at(-1) ?? m.lastVisitAt,
      }
    }
    await db.transaction('rw', [db.categories, db.menuItems, db.employees, db.diningTables, db.sharedAddons, db.addonGroups, db.discounts, db.members, db.kv], async () => {
      const alive = <T extends { deleted?: boolean }>(xs: T[]) => xs.filter((x) => !x.deleted)
      const dead = <T extends { id: string; deleted?: boolean }>(xs: T[]) => xs.filter((x) => x.deleted).map((x) => x.id)
      await db.categories.bulkPut(alive(r.categories))
      await db.categories.bulkDelete(dead(r.categories))
      await db.menuItems.bulkPut(alive(r.menuItems))
      await db.menuItems.bulkDelete(dead(r.menuItems))
      await db.employees.bulkPut(r.employees)
      await db.diningTables.bulkPut(alive(r.tables))
      await db.diningTables.bulkDelete(dead(r.tables))
      await db.sharedAddons.bulkPut(alive(r.addons))
      await db.sharedAddons.bulkDelete(dead(r.addons))
      await db.addonGroups.bulkPut(alive(r.addonGroups))
      await db.addonGroups.bulkDelete(dead(r.addonGroups))
      await db.discounts.bulkPut(alive(r.discounts))
      await db.discounts.bulkDelete(dead(r.discounts))
      await db.members.bulkPut(alive(r.members).map(withPending))
      await db.members.bulkDelete(dead(r.members))
      await db.kv.put({ key: MEMBER_SETTINGS_KEY, value: r.memberSettings })
      await db.kv.put({ key: OUTLET_KEY, value: r.outletProfile })
      await db.kv.put({ key: PAYMENT_KEY, value: r.paymentSettings })
      await db.kv.put({ key: SETTINGS_KEY, value: r.receiptSettings })
      await db.kv.put({ key: CURSOR_KEY, value: r.cursor })
      await db.kv.put({ key: 'tenant', value: r.tenant })
    })
  }
}
