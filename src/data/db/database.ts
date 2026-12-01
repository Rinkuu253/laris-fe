import Dexie, { type EntityTable } from 'dexie'
import type { Category, MenuItem } from '@/domain/entities/menu'
import type { Employee } from '@/domain/entities/employee'
import type { PaidOrder } from '@/domain/entities/order'
import type { Shift } from '@/domain/entities/shift'
import type { OutboxEntry } from '@/domain/entities/sync'
import type { DiningTable } from '@/domain/entities/table'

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
