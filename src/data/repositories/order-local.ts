import { db } from '../db/database'
import type { PaidOrder } from '@/domain/entities/order'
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
          m.points += order.pointsEarned ?? 0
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
  async all() {
    return db.orders.orderBy('paidAt').reverse().toArray()
  }
  async byShift(shiftId: string) {
    return db.orders.where('shiftId').equals(shiftId).toArray()
  }
  async nextSequence(deviceCode: string, date: string) {
    const key = `${deviceCode}:${date}`
    return db.transaction('rw', db.sequences, async () => {
      const cur = (await db.sequences.get(key))?.value ?? 0
      await db.sequences.put({ key, value: cur + 1 })
      return cur + 1
    })
  }
  async markSynced(orderIds: string[]) {
    await db.orders.where('id').anyOf(orderIds).modify({ syncStatus: 'sent' })
  }
}
