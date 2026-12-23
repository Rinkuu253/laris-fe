import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '@/data/db/database'
import type { Bill } from '@/domain/entities/bill'
import type { OrderLine } from '@/domain/entities/order'
import type { PullResult } from '@/domain/entities/sync'
import { newOutboxEntry } from '@/domain/usecases/outbox'
import { useBillsStore } from './bills-store'
import { applyPulledExtras } from './pulled'

const line = (id: string, qty = 1): OrderLine => ({ id, menuItemId: null, isCustom: true, name: id, unitPrice: 1000, menuPrice: null, qty, note: null, addons: [] })
const bill = (id: string, lines = [line(`${id}-1`)]): Bill => ({
  id, customerName: id, openedAt: '2026-12-23T10:00:00+07:00', orderType: 'dine_in', table: null, lines, orderDiscount: null, member: null,
})
const pull = (bills: PullResult['bills'], since: string | null = null) => applyPulledExtras({ attendances: [], bills, employees: [] } as unknown as PullResult, since)
const ids = () => useBillsStore.getState().bills.map((b) => b.id).sort()

describe('open bill di perangkat', () => {
  beforeEach(async () => {
    await db.outbox.clear()
    useBillsStore.setState({ bills: [] })
  })

  it('simpan tambahan hanya mengantrekan selisihnya', async () => {
    const base = bill('b', [line('kopi', 2)])
    useBillsStore.setState({ bills: [base] })
    useBillsStore.getState().update(base, { ...base, lines: [line('kopi', 3), line('roti')] }, 'e')
    await expect.poll(async () => (await db.outbox.toArray()).length).toBe(1)
    const [e] = await db.outbox.toArray()
    expect(e.type).toBe('bill.saved')
    expect((e.payload as { lines: OrderLine[] }).lines.map((l) => [l.name, l.qty])).toEqual([['roti', 1], ['kopi', 1]])
  })

  it('tarikan tidak menghidupkan bill yang sudah dibayar di sini tetapi belum terkirim', async () => {
    useBillsStore.setState({ bills: [bill('offline'), bill('ditutup-di-tempat-lain')] })
    await db.outbox.bulkAdd([
      newOutboxEntry('bill.saved', 'offline', {}),
      newOutboxEntry('order.paid', 'order', { order: { billId: 'dibayar' } }),
    ])
    await pull([{ ...bill('dibayar'), status: 'open' }, { ...bill('hp-lain'), status: 'open' }])
    expect(ids()).toEqual(['hp-lain', 'offline'])
    await db.outbox.clear()
    await pull([{ ...bill('hp-lain'), status: 'paid' }], 'cursor')
    expect(ids()).toEqual(['offline'])
  })

  it('server lama tanpa open bill tidak menghapus bill di perangkat', async () => {
    useBillsStore.setState({ bills: [bill('lokal')] })
    await pull(undefined)
    expect(ids()).toEqual(['lokal'])
  })
})
