import { uuidv7 } from '@/core/lib/id'
import { toLocalIso } from '@/core/lib/date'
import type { Channel, OrderLine, OrderType, PaidOrder, PaymentMethod } from '../entities/order'
import type { ReceiptSettings } from '../entities/receipt-settings'
import type { OutboxEntry } from '../entities/sync'
import type { AppliedDiscount } from '../entities/discount'
import type { TaxRule } from '../entities/tax'
import { maxRedeemable, pointsFor, type MemberSettings, type OrderMember } from '../entities/member'
import type { OrderRepository } from '../repositories'
import { calculateTotals, calculateTotalsWithTaxes, isPriceChanged, lineDiscount, lineTotal } from './calculate-totals'
import { checkPayment } from './payment'
import { formatReceiptNumber } from './receipt-number'
import { isoDate } from '@/core/lib/date'
import { AppError } from '@/core/lib/result'

export interface PayOrderInput {
  lines: OrderLine[]
  orderDiscount?: AppliedDiscount | null
  /** Member pelanggan, opsional. */
  member?: OrderMember | null
  memberSettings?: MemberSettings
  /** Poin member sebelum order ini (salinan perangkat), untuk saldo di struk. */
  memberPointsBefore?: number
  /** Poin yang ditukar jadi potongan. */
  redeemPoints?: number
  orderType: OrderType
  channel: Channel | null
  table: string | null
  method: PaymentMethod
  received: number
  reference: string | null
  settings: ReceiptSettings
  /** Daftar pajak terpusat dari Produk -> Pajak (opsional; fallback ke settings lama bila tidak diberikan). */
  taxRules?: TaxRule[]
  device: { id: string; code: string }
  shiftId: string
  employee: { id: string; name: string }
  startedAt: string
  /** Pesanan tersimpan yang dibayar lewat order ini (opsional). */
  savedOrderId?: string | null
  /** Open bill yang dibayar lewat order ini (opsional). */
  bill?: { id: string; lineIds: string[] } | null
}

/**
 * Menulis order paid + entri outbox dalam satu operasi atomik, sebelum struk dicetak.
 * Tidak pernah menunggu internet.
 */
export async function payOrder(repo: OrderRepository, input: PayOrderInput, now = new Date()): Promise<PaidOrder> {
  if (input.lines.length === 0) throw new AppError('EMPTY_CART', 'Keranjang masih kosong.')
  const online = input.orderType === 'online'
  if (online && !input.channel) throw new AppError('CHANNEL_REQUIRED', 'Pilih kanal ojol: GoFood, GrabFood, atau ShopeeFood.')
  if (input.method === 'ojol' && !online) throw new AppError('OJOL_ONLY_ONLINE', 'Metode Ojol hanya untuk pesanan ojek online.')
  const orderDiscount = input.orderDiscount ?? null
  const withTaxRules = input.taxRules !== undefined
  const totalsFor = (pointsCut: number) =>
    withTaxRules
      ? calculateTotalsWithTaxes(input.lines, input.settings.roundTo100, input.orderType, orderDiscount, input.taxRules, pointsCut)
      : {
          ...calculateTotals(input.lines, input.settings, input.orderType, orderDiscount, pointsCut),
          taxBreakdown: undefined,
          taxIncluded: input.settings.taxOn && input.settings.priceIncludesTax,
        }
  const redeemed = input.redeemPoints ?? 0
  if (redeemed > 0) {
    // Saldo atau pengaturan bisa berubah (hasil sinkron) sejak layar bayar dibuka.
    const allowed = input.member && input.memberSettings && !online ? maxRedeemable(input.memberPointsBefore ?? 0, totalsFor(0).subtotal, input.memberSettings) : 0
    if (redeemed > allowed) throw new AppError('POINTS_CHANGED', 'Saldo atau aturan poin berubah. Periksa lagi poin yang ditukar.')
  }
  const computed = totalsFor(redeemed * (input.memberSettings?.pointValue ?? 0))
  const { taxBreakdown, taxIncluded, ...totals } = computed
  const check = checkPayment(input.method, totals.total, input.received)
  if (!check.ok) throw new AppError('CASH_SHORT', 'Uang yang diterima kurang dari total.')

  const itemCount = input.lines.reduce((s, l) => s + l.qty, 0)
  const pointsEarned = input.member && input.memberSettings ? pointsFor(totals.subtotal, itemCount, input.memberSettings) : 0

  const seq = await repo.nextSequence(input.device.code, isoDate(now))
  const paidAt = toLocalIso(now)
  const order: PaidOrder = {
    id: uuidv7(now.getTime()),
    number: formatReceiptNumber(input.device.code, now, seq),
    deviceId: input.device.id,
    shiftId: input.shiftId,
    employeeId: input.employee.id,
    employeeName: input.employee.name,
    orderType: input.orderType,
    channel: online ? input.channel : null,
    table: input.table,
    // Bill dan pesanan tersimpan bisa terbayar di dua perangkat: id item harus unik per order di server.
    lines: input.bill || input.savedOrderId ? input.lines.map((l) => ({ ...l, id: uuidv7(now.getTime()) })) : input.lines,
    // Diskon yang potongannya 0 (mis. pesanan berubah jadi gratis) tidak dicatat.
    orderDiscount: totals.discount > 0 ? orderDiscount : null,
    member: input.member ?? null,
    savedOrderId: input.savedOrderId ?? null,
    bill: input.bill ?? null,
    pointsEarned,
    pointsRedeemed: redeemed,
    // Poin dibekukan: saldo tidak dicetak di struk.
    memberPointsTotal: input.member && input.memberSettings?.pointsOn !== false && input.memberPointsBefore !== undefined ? input.memberPointsBefore + pointsEarned - redeemed : undefined,
    taxBreakdown,
    payments: [
      {
        id: uuidv7(now.getTime()),
        method: input.method,
        amount: totals.total,
        received: input.method === 'cash' ? input.received : null,
        change: input.method === 'cash' ? check.change : null,
        reference: input.reference?.trim() || null,
      },
    ],
    ...totals,
    taxIncluded,
    createdAt: input.startedAt,
    paidAt,
    syncStatus: 'local',
  }
  const outbox: OutboxEntry = {
    id: uuidv7(now.getTime()),
    type: 'order.paid',
    entityId: order.id,
    payload: toPaidPayload(order),
    createdAt: paidAt,
    attempts: 0,
    nextAttemptAt: 0,
    status: 'pending',
  }
  await repo.savePaid(order, outbox)
  return order
}

/** Bentuk payload order.paid sesuai kontrak API. */
export function toPaidPayload(o: PaidOrder) {
  return {
    order: {
      id: o.id,
      number: o.number,
      deviceId: o.deviceId,
      shiftId: o.shiftId,
      employeeId: o.employeeId,
      orderType: o.orderType,
      channel: o.channel,
      table: o.table,
      subtotal: o.subtotal,
      discount: o.discount ?? 0,
      discountName: o.orderDiscount && o.discount ? o.orderDiscount.name : null,
      discountId: o.orderDiscount && o.discount ? o.orderDiscount.discountId : null,
      memberId: o.member?.id ?? null,
      memberName: o.member?.name ?? null,
      pointsEarned: o.member ? (o.pointsEarned ?? 0) : 0,
      pointsRedeemed: o.member ? (o.pointsRedeemed ?? 0) : 0,
      pointsDiscount: o.member ? (o.pointsDiscount ?? 0) : 0,
      savedOrderId: o.savedOrderId ?? null,
      ...(o.bill ? { billId: o.bill.id } : {}),
      serviceCharge: o.serviceCharge,
      tax: o.tax,
      rounding: o.rounding,
      total: o.total,
      taxIncluded: o.taxIncluded,
      createdAt: o.createdAt,
      paidAt: o.paidAt,
    },
    items: o.lines.map((l) => {
      const discount = lineDiscount(l)
      return {
        id: l.id,
        menuItemId: l.menuItemId,
        isCustom: l.isCustom,
        name: l.name,
        unitPrice: l.unitPrice,
        menuPrice: l.menuPrice,
        priceChanged: isPriceChanged(l),
        qty: l.qty,
        note: l.note,
        addons: l.addons,
        discount,
        discountName: discount ? l.discount!.name : null,
        discountId: discount ? l.discount!.discountId : null,
        lineTotal: lineTotal(l),
      }
    }),
    payments: o.payments,
    ...(o.bill ? { billLineIds: o.bill.lineIds } : {}),
    ...(o.taxBreakdown ? { taxBreakdown: o.taxBreakdown } : {}),
  }
}
