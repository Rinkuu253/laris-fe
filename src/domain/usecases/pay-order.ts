import { uuidv7 } from '@/core/lib/id'
import { toLocalIso } from '@/core/lib/date'
import type { Channel, OrderLine, OrderType, PaidOrder, PaymentMethod } from '../entities/order'
import type { ReceiptSettings } from '../entities/receipt-settings'
import type { OutboxEntry } from '../entities/sync'
import type { OrderRepository } from '../repositories'
import { calculateTotals, isPriceChanged, lineTotal } from './calculate-totals'
import { checkPayment } from './payment'
import { formatReceiptNumber } from './receipt-number'
import { isoDate } from '@/core/lib/date'
import { AppError } from '@/core/lib/result'

export interface PayOrderInput {
  lines: OrderLine[]
  orderType: OrderType
  channel: Channel | null
  table: string | null
  method: PaymentMethod
  received: number
  reference: string | null
  settings: ReceiptSettings
  device: { id: string; code: string }
  shiftId: string
  employee: { id: string; name: string }
  startedAt: string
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
  const totals = calculateTotals(input.lines, input.settings, input.orderType)
  const check = checkPayment(input.method, totals.total, input.received)
  if (!check.ok) throw new AppError('CASH_SHORT', 'Uang yang diterima kurang dari total.')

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
    lines: input.lines,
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
    taxIncluded: input.settings.taxOn && input.settings.priceIncludesTax,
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
      serviceCharge: o.serviceCharge,
      tax: o.tax,
      rounding: o.rounding,
      total: o.total,
      taxIncluded: o.taxIncluded,
      createdAt: o.createdAt,
      paidAt: o.paidAt,
    },
    items: o.lines.map((l) => ({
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
      lineTotal: lineTotal(l),
    })),
    payments: o.payments,
  }
}
