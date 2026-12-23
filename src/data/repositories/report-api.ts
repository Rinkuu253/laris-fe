import { z } from 'zod'
import { http } from '../api/http'
import { parseResponse } from '../api/parse'
import { roleSchema } from '@/domain/entities/employee'
import { appliedDiscountSchema, type AppliedDiscount } from '@/domain/entities/discount'
import { channelSchema, orderTypeSchema, paymentMethodSchema, lineAddonSchema, type PaidOrder } from '@/domain/entities/order'
import { transactionPageSchema, type TransactionRow } from '@/domain/entities/transaction'
import type { ReportRepository } from '@/domain/repositories'

const productRow = z.object({
  menuItemId: z.string().nullable(),
  isManual: z.boolean(),
  name: z.string(),
  categoryId: z.string().nullable(),
  categoryName: z.string().nullable(),
  sold: z.number(),
  gross: z.number(),
  service: z.number(),
  tax: z.number(),
  sales: z.number(),
})
const taxRow = z.object({ name: z.string(), pct: z.number(), included: z.boolean(), isService: z.boolean(), orderCount: z.number(), amount: z.number() })
const employeeRow = z.object({ employeeId: z.string().nullable(), trxCount: z.number(), totalSales: z.number() })
const shiftRow = z.object({
  id: z.string(),
  employeeId: z.string(),
  openedAt: z.string(),
  closedAt: z.string().nullable(),
  openingCash: z.number(),
  closingCash: z.number().nullable(),
  expectedCash: z.number().nullable(),
  difference: z.number().nullable(),
})
const attendanceItem = z.object({
  id: z.string(),
  employeeId: z.string(),
  employeeName: z.string(),
  role: roleSchema,
  businessDate: z.string(),
  clockInAt: z.string(),
  clockOutAt: z.string().nullable(),
})

/** GET /orders/:id, cukup untuk menampilkan dan mencetak ulang struk. */
export const orderDetailSchema = z.object({
  order: z.object({
    id: z.string(),
    number: z.string(),
    deviceId: z.string(),
    shiftId: z.string().nullable(),
    employeeId: z.string().nullable(),
    employeeName: z.string().nullable(),
    orderType: orderTypeSchema,
    channel: channelSchema.nullable().default(null),
    table: z.string().nullable(),
    subtotal: z.number(),
    discount: z.number().default(0),
    discountName: z.string().nullable().optional(),
    memberId: z.string().nullable().optional(),
    memberName: z.string().nullable().optional(),
    pointsEarned: z.number().optional(),
    pointsRedeemed: z.number().default(0),
    pointsDiscount: z.number().default(0),
    serviceCharge: z.number(),
    tax: z.number(),
    taxIncluded: z.boolean().default(false),
    rounding: z.number(),
    total: z.number(),
    createdAt: z.string(),
    paidAt: z.string(),
  }),
  items: z.array(
    z.object({
      id: z.string(),
      menuItemId: z.string().nullable(),
      isCustom: z.boolean(),
      name: z.string(),
      unitPrice: z.number(),
      menuPrice: z.number().nullable(),
      qty: z.number(),
      note: z.string().nullable(),
      addons: z.array(lineAddonSchema).default([]),
      discount: z.number().default(0),
      discountName: z.string().nullable().optional(),
    }),
  ),
  payments: z.array(
    z.object({
      id: z.string(),
      method: paymentMethodSchema,
      amount: z.number(),
      received: z.number().nullable(),
      change: z.number().nullable(),
      reference: z.string().nullable(),
    }),
  ),
  taxBreakdown: z
    .array(z.object({ taxId: z.string().nullable(), name: z.string(), pct: z.number(), amount: z.number(), included: z.boolean(), isService: z.boolean() }))
    .default([]),
})

/** Potongan yang sudah jadi rupiah dipasang lagi sebagai diskon nominal, supaya struk ulang sama. */
const asAmount = (name: string | null | undefined, value: number): AppliedDiscount | null =>
  value > 0 ? appliedDiscountSchema.parse({ discountId: null, name: (name || 'Diskon').slice(0, 40), kind: 'amount', value, maxAmount: null }) : null

export function toPaidOrder({ order: o, items, payments, taxBreakdown }: z.infer<typeof orderDetailSchema>): PaidOrder {
  return {
    id: o.id,
    number: o.number,
    deviceId: o.deviceId,
    shiftId: o.shiftId ?? '',
    employeeId: o.employeeId ?? '',
    employeeName: o.employeeName ?? '-',
    orderType: o.orderType,
    channel: o.channel,
    table: o.table,
    lines: items.map(({ discount, discountName, ...l }) => ({ ...l, discount: asAmount(discountName, discount) })),
    orderDiscount: asAmount(o.discountName, o.discount),
    member: o.memberName ? { id: o.memberId ?? '', name: o.memberName, phone: '' } : null,
    savedOrderId: null,
    pointsEarned: o.pointsEarned ?? 0,
    pointsRedeemed: o.pointsRedeemed,
    pointsDiscount: o.pointsDiscount,
    taxBreakdown: taxBreakdown.length ? taxBreakdown.map((t) => ({ ...t, taxId: t.taxId ?? t.name })) : undefined,
    payments,
    subtotal: o.subtotal,
    discount: o.discount,
    itemDiscount: items.reduce((s, l) => s + l.discount, 0),
    serviceCharge: o.serviceCharge,
    tax: o.tax,
    taxIncluded: o.taxIncluded,
    rounding: o.rounding,
    total: o.total,
    createdAt: o.createdAt,
    paidAt: o.paidAt,
    syncStatus: 'sent',
  }
}

const range = (from: string, to: string) => ({ params: { from, to } })

export class ReportApiRepository implements ReportRepository {
  async products(from: string, to: string) {
    const { data } = await http.get('/reports/products', range(from, to))
    return parseResponse(z.object({ rows: z.array(productRow) }), data, 'laporan produk').rows
  }
  async taxes(from: string, to: string) {
    const { data } = await http.get('/reports/taxes', range(from, to))
    return parseResponse(z.object({ rows: z.array(taxRow) }), data, 'laporan pajak').rows
  }
  async employees(from: string, to: string) {
    const { data } = await http.get('/reports/employees', range(from, to))
    return parseResponse(z.object({ rows: z.array(employeeRow) }), data, 'laporan pegawai').rows
  }
  async shifts(from: string, to: string) {
    const { data } = await http.get('/shifts', range(from, to))
    return parseResponse(z.array(shiftRow), data, 'rekap kas')
  }
  async attendances(from: string, to: string) {
    const { data } = await http.get('/attendances', range(from, to))
    return parseResponse(z.object({ items: z.array(attendanceItem) }), data, 'laporan absensi').items
  }
  async employeeOrders(from: string, to: string, employeeId: string) {
    const rows: TransactionRow[] = []
    // Paling banyak 2.000 transaksi ditampilkan per pegawai; jumlah dan totalnya tetap dari laporan.
    for (let page = 1; page <= 10; page++) {
      const { data } = await http.get('/orders', { params: { from, to, employeeId, excludeVoided: true, page, limit: 200 } })
      const r = parseResponse(transactionPageSchema, data, 'transaksi pegawai')
      rows.push(...r.items)
      if (rows.length >= r.total || r.items.length === 0) break
    }
    return rows
  }
  async order(id: string) {
    const { data } = await http.get(`/orders/${id}`)
    return toPaidOrder(parseResponse(orderDetailSchema, data, 'detail transaksi'))
  }
}
