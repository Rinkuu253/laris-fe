import { beforeEach, describe, expect, it } from 'vitest'
import { db } from './db/database'
import { CatalogLocalRepository } from './repositories/catalog-local'
import { DemoAdminRepository, DemoSyncGateway } from './demo/demo-repositories'
import { defaultPaymentSettings } from '@/domain/entities/payment-settings'

// Mode lokal (IndexedDB) harus tetap jalan penuh tanpa backend.
describe('master data mode lokal', () => {
  const admin = new DemoAdminRepository()
  const catalog = new CatalogLocalRepository()
  const pull = async () => catalog.applyPull(await new DemoSyncGateway().pull())

  beforeEach(async () => {
    await Promise.all(db.tables.map((t) => t.clear()))
  })

  it('meja: tambah, nama unik, nonaktif dan hapus sampai ke kasir', async () => {
    const t = await admin.createTable({ name: 'Bar 1', area: 'Bar', active: true })
    await expect(admin.createTable({ name: 'bar 1', area: null, active: true })).rejects.toThrow('Nama meja sudah dipakai')
    await pull()
    expect((await catalog.tables()).map((x) => x.name)).toContain('Bar 1')

    await admin.updateTable(t.id, { active: false })
    await pull()
    expect((await catalog.tables()).map((x) => x.name)).not.toContain('Bar 1')

    await admin.deleteTable(t.id)
    await pull()
    expect(await db.diningTables.get(t.id)).toBeUndefined()
    // Nama boleh dipakai lagi setelah dihapus.
    await expect(admin.createTable({ name: 'Bar 1', area: null, active: true })).resolves.toMatchObject({ name: 'Bar 1' })
  })

  it('pengaturan pembayaran disimpan rapi dan ikut tarik ke kasir', async () => {
    expect(await catalog.paymentSettings()).toEqual(defaultPaymentSettings)
    const saved = await admin.savePaymentSettings({ ...defaultPaymentSettings, edcOn: true, edcBanks: ['BRI', ' bri '], channels: { gofood: true, grabfood: false, shopeefood: false } })
    expect(saved.edcBanks).toEqual(['BRI'])
    await pull()
    const local = await catalog.paymentSettings()
    expect(local.channels.grabfood).toBe(false)
    expect(local.edcBanks).toEqual(['BRI'])
  })
})
