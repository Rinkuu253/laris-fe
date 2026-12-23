import { db } from './database'

/**
 * Penanda pemilik data kerja di perangkat ini: `<mode>:<tenantId>`.
 * Data kerja (salinan menu, karyawan, transaksi, antrean) hanya milik satu akun kafe.
 * Disimpan di localStorage supaya bisa dibaca sinkron saat aplikasi dibuka.
 */
const WORKSPACE_KEY = 'laris.workspace'
/** Penanda lama dari versi sebelumnya (hanya id tenant). */
const LEGACY_TENANT_KEY = 'laris.lastTenant'

export const workspaceId = (mode: string, tenantId: string) => `${mode}:${tenantId}`

export function currentWorkspace(): string | null {
  try {
    const w = localStorage.getItem(WORKSPACE_KEY)
    if (w) return w
    const legacy = localStorage.getItem(LEGACY_TENANT_KEY)
    return legacy ? `?:${legacy}` : null
  } catch {
    return null
  }
}

export function setCurrentWorkspace(id: string) {
  try {
    localStorage.setItem(WORKSPACE_KEY, id)
    localStorage.removeItem(LEGACY_TENANT_KEY)
  } catch {
    /* penyimpanan diblokir: lanjut tanpa penanda */
  }
}

/**
 * Kunci kv yang termasuk data kerja akun. Data "server" mode lokal (localAccount, localMenu,
 * demo*Store, dst.) sengaja tidak ikut: itu milik akun lokal masing-masing.
 */
const WORKING_KV_KEYS = [
  'receiptSettings',
  'paymentSettings',
  'outletProfile',
  'memberSettings',
  'syncCursor',
  'tenant',
  'laris.cart',
  'laris.savedOrders',
  'laris.bills',
]

/** Antrean yang belum terkirim ke server (akan hilang bila data kerja dikosongkan). */
export const pendingOutboxCount = () => db.outbox.where('status').anyOf('pending', 'failed').count()

/**
 * Kosongkan data kerja akun di IndexedDB. Pengaturan printer, bahasa, dan tema tidak tersentuh.
 * `keepTransactions`: hanya salinan data master yang dibuang (ditarik ulang dari server);
 * transaksi, shift, dan antrean dipertahankan.
 */
export async function clearWorkingData(opts: { keepTransactions?: boolean } = {}) {
  const tables = [
    ...(opts.keepTransactions ? [] : [db.orders, db.shifts, db.outbox, db.sequences]),
    db.employees,
    db.categories,
    db.menuItems,
    db.diningTables,
    db.sharedAddons,
    db.addonGroups,
    db.discounts,
    db.members,
  ]
  await db.transaction('rw', [db.kv, ...tables], async () => {
    await Promise.all(tables.map((t) => t.clear()))
    await db.kv.bulkDelete(WORKING_KV_KEYS)
  })
}
