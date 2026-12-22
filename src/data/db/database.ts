import Dexie, { type EntityTable } from 'dexie'
import type { AddonGroup, Category, MenuItem, SharedAddon } from '@/domain/entities/menu'
import type { Discount } from '@/domain/entities/discount'
import type { Employee } from '@/domain/entities/employee'
import type { PaidOrder } from '@/domain/entities/order'
import type { Shift } from '@/domain/entities/shift'
import type { OutboxEntry } from '@/domain/entities/sync'
import type { DiningTable } from '@/domain/entities/table'
import type { Member } from '@/domain/entities/member'

export interface KvRow {
  key: string
  value: unknown
}

export interface SequenceRow {
  key: string // `${deviceCode}:${YYYY-MM-DD}`
  value: number
}

/** Semua data kerja kasir di IndexedDB. Lihat "Model data dan penyimpanan lokal" di rancangan. */
export class LarisDb extends Dexie {
  categories!: EntityTable<Category, 'id'>
  menuItems!: EntityTable<MenuItem, 'id'>
  employees!: EntityTable<Employee, 'id'>
  orders!: EntityTable<PaidOrder, 'id'>
  shifts!: EntityTable<Shift, 'id'>
  outbox!: EntityTable<OutboxEntry, 'id'>
  sequences!: EntityTable<SequenceRow, 'key'>
  kv!: EntityTable<KvRow, 'key'>
  diningTables!: EntityTable<DiningTable, 'id'>
  sharedAddons!: EntityTable<SharedAddon, 'id'>
  addonGroups!: EntityTable<AddonGroup, 'id'>
  discounts!: EntityTable<Discount, 'id'>
  members!: EntityTable<Member, 'id'>

  constructor(name = 'laris') {
    super(name)
    this.version(1).stores({
      categories: 'id, sort',
      menuItems: 'id, categoryId, name',
      employees: 'id, name',
      orders: 'id, number, shiftId, paidAt, syncStatus',
      shifts: 'id, deviceId, openedAt, closedAt',
      outbox: 'id, status, nextAttemptAt, entityId',
      sequences: 'key',
      kv: 'key',
    })
    // v2: master meja (dine-in).
    this.version(2).stores({ diningTables: 'id, sort' })
    // v3: add-on bersama dan diskon.
    this.version(3).stores({ sharedAddons: 'id, sort', discounts: 'id, sort' })
    // v4: member pelanggan (salinan untuk cari dan daftar offline di kasir).
    this.version(4).stores({ members: 'id, phone, name' })
    // v5: kategori add-on. Cursor dihapus supaya tarik berikutnya lengkap: versi lama aplikasi
    // mungkin sudah melewati perubahan addonGroups/addonGroupIds tanpa menyimpannya.
    this.version(5)
      .stores({ addonGroups: 'id, sort' })
      .upgrade((tx) => tx.table('kv').delete('syncCursor'))
  }
}

export const db = new LarisDb()

/** Minta penyimpanan permanen agar browser (terutama iOS Safari) tidak menghapus data. */
export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (navigator.storage?.persist) return await navigator.storage.persist()
  } catch {
    /* abaikan */
  }
  return false
}
