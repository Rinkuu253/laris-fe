import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '@/data/db/database'
import { MemberLocalRepository } from '@/data/repositories/member-local'
import { OrderLocalRepository } from '@/data/repositories/order-local'
import { CatalogLocalRepository } from '@/data/repositories/catalog-local'
import { DemoAdminRepository, DemoSyncGateway } from '@/data/demo/demo-repositories'
import { normalizePhone, pointsFor, searchMembers, toOrderMember } from '../entities/member'
import { memberOnlyIds, pickableDiscounts, type Discount } from '../entities/discount'
import { defaultReceiptSettings } from '../entities/receipt-settings'
import { registerMember } from './register-member'
import { payOrder, toPaidPayload } from './pay-order'
import { buildReceipt } from './build-receipt'
import { addCustomItem } from './cart'

const base = {
  orderType: 'take_away' as const,
  channel: null,
  table: null,
  reference: null,
  settings: { ...defaultReceiptSettings, serviceOn: false, taxOn: false, roundTo100: false },
  device: { id: 'dev1', code: 'KSR1' },
  shiftId: 'shift1',
  employee: { id: 'e1', name: 'Rina' },
  startedAt: '2026-12-02T10:00:00+07:00',
}

describe('aturan member', () => {
  it('no HP dinormalisasi sama dengan backend', () => {
    expect(normalizePhone('+62 812-3456-7890')).toBe('081234567890')
    expect(normalizePhone('812 3456 7890')).toBe('081234567890')
    expect(normalizePhone('0812')).toBeNull()
  })
  it('poin dari subtotal, dibulatkan ke bawah', () => {
    expect(pointsFor(45500, { pointsOn: true, pointsPerAmount: 10000 })).toBe(4)
    expect(pointsFor(9999, { pointsOn: true, pointsPerAmount: 10000 })).toBe(0)
    expect(pointsFor(45500, { pointsOn: false, pointsPerAmount: 10000 })).toBe(0)
  })
  it('diskon khusus member hanya muncul bila ada member', () => {
    const list = [
      { id: 'a', name: 'Member 10%', kind: 'percent', value: 10, scope: 'order', maxAmount: null, membersOnly: true, active: true, sort: 1, deleted: false },
      { id: 'b', name: 'Promo', kind: 'amount', value: 1000, scope: 'order', maxAmount: null, membersOnly: false, active: true, sort: 2, deleted: false },
    ] satisfies Discount[]
    expect(pickableDiscounts(list, 'order').map((d) => d.id)).toEqual(['b'])
    expect(pickableDiscounts(list, 'order', true).map((d) => d.id)).toEqual(['a', 'b'])
    expect([...memberOnlyIds(list)]).toEqual(['a'])
  })
})

describe('member di kasir', () => {
  beforeEach(async () => {
    await db.delete()
    await db.open()
  })

  it('daftar offline: member + outbox member.created, no HP ganda ditolak', async () => {
    const repo = new MemberLocalRepository()
    const m = await registerMember(repo, { name: ' Sari ', phone: '+62 857 0000 1111', email: '', birthDate: '', note: '' })
    expect(m).toMatchObject({ name: 'Sari', phone: '085700001111', points: 0 })
    const entry = await db.outbox.get({ entityId: m.id })
    expect(entry?.type).toBe('member.created')
    expect(entry?.payload).toMatchObject({ id: m.id, name: 'Sari', phone: '085700001111' })
    await expect(registerMember(repo, { name: 'Sari 2', phone: '085700001111', email: '', birthDate: '', note: '' })).rejects.toThrow('sudah terdaftar')
    await expect(registerMember(repo, { name: 'X', phone: '123', email: '', birthDate: '', note: '' })).rejects.toThrow('No HP tidak valid')
    expect(searchMembers(await repo.list(), '5700').map((x) => x.name)).toEqual(['Sari'])
  })

  it('bayar dengan member: poin di payload, struk, dan salinan lokal; tanpa member tetap jalan', async () => {
    const members = new MemberLocalRepository()
    const m = await registerMember(members, { name: 'Sari', phone: '085700001111', email: '', birthDate: '', note: '' })
    const lines = addCustomItem([], { name: 'Latte', price: 45500, qty: 1 })
    const settings = { pointsOn: true, pointsPerAmount: 10000 }
    const order = await payOrder(new OrderLocalRepository(), { ...base, lines, method: 'qris', received: 0, member: toOrderMember(m), memberSettings: settings, memberPointsBefore: 0 })
    expect(order.pointsEarned).toBe(4)
    expect(toPaidPayload(order).order).toMatchObject({ memberId: m.id, memberName: 'Sari', pointsEarned: 4 })
    const local = await db.members.get(m.id)
    expect(local).toMatchObject({ points: 4, visitCount: 1, totalSpent: 45500 })
    const text = buildReceipt(order, base.settings, { name: 'Kopi', address: '', phone: '', social: '', npwp: '' })
      .map((l) => (l.kind === 'pair' ? `${l.left} ${l.right}` : l.kind === 'text' ? l.text : ''))
      .join('\n')
    expect(text).toContain('Member')
    expect(text).toContain('+4')

    const plain = await payOrder(new OrderLocalRepository(), { ...base, lines, method: 'qris', received: 0 })
    expect(toPaidPayload(plain).order).toMatchObject({ memberId: null, memberName: null, pointsEarned: 0 })
  })

  it('tarik tidak menghapus poin dari order yang belum terkirim', async () => {
    const admin = new DemoAdminRepository()
    const catalog = new CatalogLocalRepository()
    const created = await admin.createMember({ name: 'Budi', phone: '081211112222', email: null, birthDate: null, note: null })
    await expect(admin.createMember({ name: 'Budi 2', phone: '081211112222', email: null, birthDate: null, note: null })).rejects.toThrow('sudah terdaftar')
    const lines = addCustomItem([], { name: 'Kopi', price: 20000, qty: 1 })
    await payOrder(new OrderLocalRepository(), { ...base, lines, method: 'qris', received: 0, member: toOrderMember(created), memberSettings: { pointsOn: true, pointsPerAmount: 10000 } })
    await catalog.applyPull(await new DemoSyncGateway().pull())
    expect((await db.members.get(created.id))?.points).toBe(2)
    const detail = await admin.memberDetail(created.id)
    expect(detail.member).toMatchObject({ points: 2, visitCount: 1 })
    expect(detail.orders).toHaveLength(1)
  })
})
