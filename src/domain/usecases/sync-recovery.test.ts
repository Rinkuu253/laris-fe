import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '@/data/db/database'
import { OrderLocalRepository } from '@/data/repositories/order-local'
import { OutboxLocalRepository } from '@/data/repositories/outbox-local'
import type { PullResult, PushResult } from '../entities/sync'
import { defaultReceiptSettings } from '../entities/receipt-settings'
import type { CatalogRepository, SyncGateway } from '../repositories'
import { addCustomItem } from './cart'
import { payOrder } from './pay-order'
import { pullCatalog, pushOutbox } from './sync'

const orders = new OrderLocalRepository()
const outbox = new OutboxLocalRepository()
const now = new Date('2026-12-23T10:00:00+07:00')

const pay = () =>
  payOrder(
    orders,
    {
      orderType: 'take_away', channel: null, table: null, reference: null, method: 'cash', received: 20000,
      settings: { ...defaultReceiptSettings, serviceOn: false, taxOn: false, roundTo100: false },
      device: { id: 'dev1', code: 'KSR1' }, shiftId: 's1', employee: { id: 'e1', name: 'Rina' },
      startedAt: '2026-12-23T09:59:00+07:00',
      lines: addCustomItem([], { name: 'Teh tarik', price: 18000, qty: 1 }),
    },
    now,
  )

const deps = (server: { pull?: Partial<PullResult>; push?: (id: string) => Omit<PushResult, 'id'> }) => ({
  orders,
  outbox,
  catalog: { applyPull: async () => {} } as unknown as CatalogRepository,
  gateway: {
    pull: async () => ({ cursor: 'c', ...server.pull }) as PullResult,
    push: async (entries) => entries.map((e) => ({ id: e.id, ...server.push!(e.id) })),
  } satisfies SyncGateway,
})

describe('pemulihan sinkron', () => {
  beforeEach(async () => {
    await db.delete()
    await db.open()
  })

  it('transaksi yang tercatat terkirim padahal ditolak masuk antrean lagi', async () => {
    const order = await pay()
    await pushOutbox(deps({ push: () => ({ status: 'duplicate' }) }))
    expect((await db.orders.get(order.id))?.syncStatus).toBe('sent')

    const [entry] = await db.outbox.toArray()
    await pullCatalog(deps({ pull: { rejectedEntries: [{ id: entry.id, reason: 'x' }, { id: 'tidak-dikenal', reason: null }] } }), null)
    expect(await outbox.pendingCount()).toBe(1)
    expect((await db.orders.get(order.id))?.syncStatus).toBe('local')
  })

  it('entri yang ditolak bisa dicoba lagi', async () => {
    await pay()
    await pushOutbox(deps({ push: () => ({ status: 'rejected', reason: 'x' }) }))
    expect(await outbox.pendingCount()).toBe(0)
    await outbox.requeueFailed()
    expect(await pushOutbox(deps({ push: () => ({ status: 'ok' }) }))).toEqual({ sent: 1, failed: 0 })
  })

  it('nomor struk melanjutkan urutan server dan tidak pernah mundur', async () => {
    const pull = (seq: number) => pullCatalog(deps({ pull: { device: { code: 'KSR1' }, receiptSequences: [{ date: '2026-12-23', seq }] } }), null)
    await pull(12)
    expect((await pay()).number).toBe('KSR1-20261223-0013')
    await pull(5)
    expect((await pay()).number).toBe('KSR1-20261223-0014')
  })

  it('nomor pengganti dari server disimpan di transaksi lokal', async () => {
    const order = await pay()
    await pushOutbox(deps({ push: () => ({ status: 'conflict', number: `${order.number}-2` }) }))
    expect(await db.orders.get(order.id)).toMatchObject({ number: `${order.number}-2`, syncStatus: 'sent' })
  })
})
