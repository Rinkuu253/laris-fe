import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '@/data/db/database'
import { MemberLocalRepository } from '@/data/repositories/member-local'
import { OrderLocalRepository } from '@/data/repositories/order-local'
import { CatalogLocalRepository } from '@/data/repositories/catalog-local'
import { DemoAdminRepository, DemoSyncGateway } from '@/data/demo/demo-repositories'
import { defaultMemberSettings, maxRedeemable, normalizePhone, pointsFor, searchMembers, toOrderMember } from '../entities/member'
import { memberOnlyIds, pickableDiscounts, type Discount } from '../entities/discount'
import { defaultReceiptSettings } from '../entities/receipt-settings'
import { registerMember } from './register-member'
import { payOrder, toPaidPayload } from './pay-order'
import { buildReceipt } from '../receipt'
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

const rate10k = { ...defaultMemberSettings, pointsPerAmount: 10000 }

describe('aturan member', () => {
  it('bawaan setara 1%: belanja Rp50.000 = 500 poin = potongan Rp500', () => {
    const s = { ...defaultMemberSettings, redeemOn: true }
    const earned = pointsFor(50000, 1, s)
    expect(earned).toBe(500)
    expect(maxRedeemable(earned, 50000, s) * s.pointValue).toBe(500)
  })
  it('no HP dinormalisasi sama dengan backend', () => {
    expect(normalizePhone('+62 812-3456-7890')).toBe('081234567890')
    expect(normalizePhone('812 3456 7890')).toBe('081234567890')
    expect(normalizePhone('0812')).toBeNull()
  })
  it('poin dari subtotal, dibulatkan ke bawah', () => {
    expect(pointsFor(45500, 1, { ...rate10k, pointsOn: true })).toBe(4)
    expect(pointsFor(45500, 1, { ...rate10k, earnPoints: 5 })).toBe(20)
    expect(pointsFor(9999, 1, { ...rate10k, pointsOn: true })).toBe(0)
    expect(pointsFor(45500, 1, { ...rate10k, pointsOn: false })).toBe(0)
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
    const settings = { ...rate10k, pointsOn: true }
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
    await payOrder(new OrderLocalRepository(), { ...base, lines, method: 'qris', received: 0, member: toOrderMember(created), memberSettings: { ...rate10k, pointsOn: true } })
    await catalog.applyPull(await new DemoSyncGateway().pull())
    expect((await db.members.get(created.id))?.points).toBe(2)
    const detail = await admin.memberDetail(created.id)
    expect(detail.member).toMatchObject({ points: 2, visitCount: 1 })
    expect(detail.orders).toHaveLength(1)
  })

  it('tukar poin: potongan terpisah dari diskon, pajak dan poin baru dari sisa tagihan', async () => {
    const members = new MemberLocalRepository()
    const m = await registerMember(members, { name: 'Sari', phone: '085700001111', email: '', birthDate: '', note: '' })
    await db.members.update(m.id, { points: 120 })
    const memberSettings = { ...rate10k, redeemOn: true, pointValue: 100 }
    const order = await payOrder(new OrderLocalRepository(), {
      ...base,
      settings: { ...base.settings, taxOn: true, taxPct: 10, priceIncludesTax: false },
      lines: addCustomItem([], { name: 'Latte', price: 50000, qty: 1 }),
      orderDiscount: { discountId: null, name: 'Promo', kind: 'percent', value: 10, maxAmount: null },
      method: 'qris', received: 0, member: toOrderMember(m), memberSettings, memberPointsBefore: 120, redeemPoints: 120,
    })
    expect(order).toMatchObject({ discount: 5000, pointsRedeemed: 120, pointsDiscount: 12000, subtotal: 33000, tax: 3300, total: 36300, pointsEarned: 3, memberPointsTotal: 3 })
    expect(toPaidPayload(order).order).toMatchObject({ pointsRedeemed: 120, pointsDiscount: 12000, discount: 5000, subtotal: 33000 })
    expect((await db.members.get(m.id))?.points).toBe(3)
    const pairs = buildReceipt(order, base.settings, { name: 'Kopi', address: '', phone: '', social: '', npwp: '' }).flatMap((l) => (l.kind === 'pair' ? [`${l.left} ${l.right}`] : []))
    expect(pairs).toEqual(expect.arrayContaining(['Subtotal 50.000', 'Tukar 120 poin -12.000', 'Total poin 3']))
  })

  it('tukar poin ditolak bila melebihi saldo, tagihan, dibekukan, atau pesanan ojol', async () => {
    const on = { ...rate10k, redeemOn: true, pointValue: 100 }
    expect(maxRedeemable(120, 5050, on)).toBe(50)
    expect(maxRedeemable(20, 5050, on)).toBe(20)
    expect(maxRedeemable(-5, 5050, on)).toBe(0)
    expect(maxRedeemable(120, 5050, { ...on, redeemOn: false })).toBe(0)
    expect(maxRedeemable(120, 5050, { ...on, pointsOn: false })).toBe(0)
    const m = await registerMember(new MemberLocalRepository(), { name: 'Sari', phone: '085700001111', email: '', birthDate: '', note: '' })
    const input = { ...base, lines: addCustomItem([], { name: 'Latte', price: 50000, qty: 1 }), method: 'qris' as const, received: 0, member: toOrderMember(m), memberPointsBefore: 10, redeemPoints: 10 }
    const repo = new OrderLocalRepository()
    await expect(payOrder(repo, { ...input, memberSettings: on, redeemPoints: 11 })).rejects.toThrow('poin berubah')
    await expect(payOrder(repo, { ...input, memberSettings: { ...on, pointsOn: false } })).rejects.toThrow('poin berubah')
    await expect(payOrder(repo, { ...input, memberSettings: on, orderType: 'online', channel: 'gofood', method: 'ojol' })).rejects.toThrow('poin berubah')
    expect(await db.orders.count()).toBe(0)
  })

  it('poin dibekukan: tidak bertambah dan saldo tidak dicetak', async () => {
    const m = await registerMember(new MemberLocalRepository(), { name: 'Sari', phone: '085700001111', email: '', birthDate: '', note: '' })
    await db.members.update(m.id, { points: 40 })
    const order = await payOrder(new OrderLocalRepository(), {
      ...base, lines: addCustomItem([], { name: 'Latte', price: 50000, qty: 1 }), method: 'qris', received: 0,
      member: toOrderMember(m), memberSettings: { ...rate10k, pointsOn: false }, memberPointsBefore: 40,
    })
    expect(order.pointsEarned).toBe(0)
    expect(order.memberPointsTotal).toBeUndefined()
    expect((await db.members.get(m.id))?.points).toBe(40)
  })

  it('1 poin per item: dihitung per jumlah, add-on tidak, gratis tidak dapat poin', async () => {
    const m = await registerMember(new MemberLocalRepository(), { name: 'Sari', phone: '085700001111', email: '', birthDate: '', note: '' })
    const perItem = { ...rate10k, earnMode: 'item' as const }
    const lines = addCustomItem(addCustomItem([], { name: 'Latte', price: 25000, qty: 2 }), { name: 'Roti', price: 5000, qty: 1 })
    lines[0]!.addons = [{ addonId: null, name: 'Shot', price: 5000, isCustom: true }]
    const input = { ...base, method: 'qris' as const, received: 0, member: toOrderMember(m), memberSettings: perItem }
    expect((await payOrder(new OrderLocalRepository(), { ...input, lines })).pointsEarned).toBe(3)
    expect((await payOrder(new OrderLocalRepository(), { ...input, lines: addCustomItem([], { name: 'Bonus', price: 0, qty: 2 }) })).pointsEarned).toBe(0)
  })
})
