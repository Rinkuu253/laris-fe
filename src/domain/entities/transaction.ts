import { z } from 'zod'

/** Transaksi di server (GET /orders), untuk halaman Transaksi di area kelola. */
export const orderStatusSchema = z.enum(['paid', 'voided', 'refunded'])
export type OrderStatus = z.infer<typeof orderStatusSchema>

export const transactionRowSchema = z.object({
  id: z.string(),
  number: z.string(),
  deviceCode: z.string(),
  employeeName: z.string().nullable(),
  orderType: z.string(),
  table: z.string().nullable(),
  memberName: z.string().nullable().optional(),
  total: z.number(),
  status: orderStatusSchema,
  paymentMethod: z.string().nullable().optional(),
  flags: z.array(z.string()).default([]),
  paidAt: z.string(),
})
export type TransactionRow = z.infer<typeof transactionRowSchema>

export const transactionPageSchema = z.object({
  items: z.array(transactionRowSchema),
  page: z.number(),
  limit: z.number(),
  total: z.number(),
})
export type TransactionPage = z.infer<typeof transactionPageSchema>

export const orderEventSchema = z.object({
  id: z.string(),
  type: z.enum(['void', 'refund']),
  amount: z.number(),
  reason: z.string(),
  approvedBy: z.string().nullable(),
  approvedByName: z.string().nullable().optional(),
  source: z.string(),
  createdAt: z.string(),
})
export type OrderEvent = z.infer<typeof orderEventSchema>

export const transactionDetailSchema = z.object({
  order: z
    .object({
      id: z.string(),
      number: z.string(),
      status: orderStatusSchema,
      total: z.number(),
      subtotal: z.number(),
      discount: z.number().optional(),
      pointsRedeemed: z.number().default(0),
      pointsDiscount: z.number().default(0),
      serviceCharge: z.number(),
      tax: z.number(),
      rounding: z.number(),
      orderType: z.string(),
      table: z.string().nullable(),
      memberName: z.string().nullable().optional(),
      deviceCode: z.string(),
      employeeName: z.string().nullable(),
      flags: z.array(z.string()).default([]),
      paidAt: z.string(),
    })
    .passthrough(),
  items: z.array(z.object({ id: z.string(), name: z.string(), qty: z.number(), lineTotal: z.number(), note: z.string().nullable().optional() }).passthrough()),
  payments: z.array(z.object({ id: z.string(), method: z.string(), amount: z.number(), reference: z.string().nullable().optional() }).passthrough()),
  events: z.array(orderEventSchema),
})
export type TransactionDetail = z.infer<typeof transactionDetailSchema>

/** Penanda server yang perlu ditinjau pemilik. */
export const FLAG_SAVED_ORDER_TWICE = 'saved_order_paid_twice'
export const FLAG_BILL_TWICE = 'bill_paid_twice'
export const isPaidTwice = (flag: string) => flag === FLAG_SAVED_ORDER_TWICE || flag === FLAG_BILL_TWICE

export const voidInputSchema = z.object({
  reason: z.string().trim().min(3, 'Alasan minimal 3 huruf').max(200, 'Maksimal 200 karakter'),
})
