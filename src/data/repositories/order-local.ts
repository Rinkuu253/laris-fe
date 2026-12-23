import { db } from '../db/database'
import { isCountable, type PaidOrder } from '@/domain/entities/order'
import type { OutboxEntry } from '@/domain/entities/sync'
import type { OrderRepository } from '@/domain/repositories'

export class OrderLocalRepository implements OrderRepository {
  async savePaid(order: PaidOrder, outbox: OutboxEntry) {
    // Satu transaksi IndexedDB: gagal satu, gagal semua.
    await db.transaction('rw', db.orders, db.outbox, db.members, async () => {
      await db.orders.add(order)
      await db.outbox.add(outbox)
      // Statistik member di perangkat ikut naik sampai tarik berikutnya membawa angka server.
      if (order.member) {
        await db.members.where('id').equals(order.member.id).modify((m) => {
          m.points += (order.pointsEarned ?? 0) - (order.pointsRedeemed ?? 0)
          m.visitCount += 1
          m.totalSpent += order.total - order.tax
          m.lastVisitAt = order.paidAt
        })
      }
    })
  }
  async recent(limit: number) {
    return db.orders.orderBy('paidAt').reverse().limit(limit).toArray()
  }
  /** Untuk laporan dan dashboard lokal: order batal (void) tidak ikut. */
  async all() {
    return (await db.orders.orderBy('paidAt').reverse().toArray()).filter(isCountable)
  }
  /** Untuk rekap kas: order batal tidak ikut. */
  async byShift(shiftId: string) {
    return (await db.orders.where('shiftId').equals(shiftId).toArray()).filter(isCountable)
  }
  /** Tandai order lokal batal (hasil /sync/pull voidedOrders, atau void dari area kelola). */
  async markVoided(voids: { orderId: string; voidedAt: string; reason: string }[]) {
    if (voids.length === 0) return
    await db.transaction('rw', db.orders, async () => {
      for (const v of voids) await db.orders.update(v.orderId, { voidedAt: v.voidedAt, voidReason: v.reason })
    })
  }
  async nextSequence(deviceCode: string, date: string) {
    const key = `${deviceCode}:${date}`
    return db.transaction('rw', db.sequences, async () => {
      const cur = (await db.sequences.get(key))?.value ?? 0
      await db.sequences.put({ key, value: cur + 1 })
      return cur + 1
    })
  }
  async raiseSequences(deviceCode: string, sequences: { date: string; seq: number }[]) {
    await db.transaction('rw', db.sequences, async () => {
      for (const { date, seq } of sequences) {
        const key = `${deviceCode}:${date}`
        const cur = (await db.sequences.get(key))?.value ?? 0
        if (seq > cur) await db.sequences.put({ key, value: seq })
      }
    })
  }
  async renumber(orders: { id: string; number: string }[]) {
    await db.transaction('rw', db.orders, async () => {
      for (const o of orders) await db.orders.update(o.id, { number: o.number })
    })
  }
  async markSynced(orderIds: string[]) {
    await db.orders.where('id').anyOf(orderIds).modify({ syncStatus: 'sent' })
  }
}
