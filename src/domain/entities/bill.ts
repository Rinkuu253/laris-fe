import type { AppliedDiscount } from './discount'
import type { OrderMember } from './member'
import type { OrderLine, OrderType } from './order'

/** Open bill yang belum dibayar. Dibayar di akhir, bisa ditambah dari perangkat mana pun. */
export interface Bill {
  id: string
  customerName: string
  openedAt: string
  /** Bukan ojol: pesanan ojol selalu dibayar lewat aplikasi mitra. */
  orderType: Exclude<OrderType, 'online'>
  table: string | null
  lines: OrderLine[]
  orderDiscount: AppliedDiscount | null
  member: OrderMember | null
}

export interface PulledBill extends Bill {
  status: 'open' | 'paid' | 'cancelled'
}
