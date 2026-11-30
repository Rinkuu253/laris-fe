import { beforeEach, describe, expect, it } from 'vitest'
import { payOrder } from './pay-order'
import { OrderLocalRepository } from '@/data/repositories/order-local'
import { db } from '@/data/db/database'
import { defaultReceiptSettings } from '../entities/receipt-settings'
import { addCustomItem } from './cart'
import { verifyPin } from './verify-pin'
import { hashPin } from '@/core/lib/crypto'

const base = {
  orderType: 'take_away' as const,
  channel: null,
  table: null,
  reference: null,
  settings: { ...defaultReceiptSettings, serviceOn: false, taxOn: false, roundTo100: false },
  device: { id: 'dev1', code: 'KSR1' },
  shiftId: 'shift1',
  employee: { id: 'e1', name: 'Rina' },
  startedAt: '2026-11-29T21:00:00+07:00',
}

describe('payOrder', () => {
  beforeEach(async () => {
    await db.delete()
    await db.open()
  })

  it('menulis order dan outbox bersama, nomor struk berurutan per perangkat', async () => {
    const repo = new OrderLocalRepository()
    const lines = addCustomItem([], { name: 'Teh tarik', price: 18000, qty: 1 })
    const now = new Date('2026-11-29T21:24:00+07:00')
    const a = await payOrder(repo, { ...base, lines, method: 'cash', received: 20000 }, now)
    const b = await payOrder(repo, { ...base, lines, method: 'qris', received: 0 }, now)
    expect(a.number).toMatch(/^KSR1-20261129-0001$/)
    expect(b.number).toMatch(/^KSR1-20261129-0002$/)
    expect(a.payments[0]).toMatchObject({ method: 'cash', received: 20000, change: 2000 })
    expect(await db.outbox.count()).toBe(2)
    const entry = await db.outbox.get({ entityId: a.id })
    expect(entry?.type).toBe('order.paid')
  })

  it('menolak tunai yang kurang', async () => {
    const repo = new OrderLocalRepository()
    const lines = addCustomItem([], { name: 'Teh tarik', price: 18000, qty: 1 })
    await expect(payOrder(repo, { ...base, lines, method: 'cash', received: 10000 })).rejects.toThrow('kurang')
    expect(await db.orders.count()).toBe(0)
  })
})

describe('verifyPin', () => {
  it('mencocokkan PIN dengan hash PBKDF2 dari server', async () => {
    const salt = '00112233445566778899aabbccddeeff'
    const e = { id: 'e', name: 'Rina', role: 'kasir' as const, pinSalt: salt, pinHash: await hashPin('2468', salt), active: true }
    expect(await verifyPin(e, '2468')).toBe(true)
    expect(await verifyPin(e, '1111')).toBe(false)
    expect(await verifyPin({ ...e, active: false }, '2468')).toBe(false)
  })
})

describe('payOrder ojol', () => {
  it('wajib kanal dan metode Ojol hanya untuk pesanan online', async () => {
    await db.delete()
    await db.open()
    const repo = new OrderLocalRepository()
    const lines = addCustomItem([], { name: 'Teh tarik', price: 18000, qty: 1 })
    await expect(payOrder(repo, { ...base, lines, orderType: 'online', method: 'ojol', received: 0 })).rejects.toThrow('kanal')
    await expect(payOrder(repo, { ...base, lines, method: 'ojol', received: 0 })).rejects.toThrow('Ojol')
    const o = await payOrder(repo, { ...base, lines, orderType: 'online', channel: 'gofood', method: 'ojol', received: 0, reference: 'GF-123' })
    expect(o).toMatchObject({ channel: 'gofood', payments: [{ method: 'ojol', received: null, change: null, reference: 'GF-123' }] })
  })
})
