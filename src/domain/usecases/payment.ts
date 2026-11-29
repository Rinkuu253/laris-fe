import type { PaymentMethod } from '../entities/order'

export interface PaymentCheck {
  ok: boolean
  change: number
  shortBy: number
}

/** Tunai harus menutup total. QRIS/EDC dicatat manual sebesar total. */
export function checkPayment(method: PaymentMethod, total: number, received: number): PaymentCheck {
  if (method !== 'cash') return { ok: true, change: 0, shortBy: 0 }
  const diff = received - total
  return { ok: diff >= 0, change: Math.max(0, diff), shortBy: Math.max(0, -diff) }
}

/** Tombol uang cepat: uang pas, lalu kelipatan 50rb/100rb terdekat, lalu 200rb. */
export function quickCashOptions(total: number): number[] {
  const up = (n: number, step: number) => Math.ceil(n / step) * step
  const values = [total, up(total, 10_000), up(total, 50_000), up(total, 100_000), 200_000]
  return values.filter((v, i, a) => v >= total && a.indexOf(v) === i).slice(0, 4)
}
