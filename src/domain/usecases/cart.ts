import { uuidv7 } from '@/core/lib/id'
import type { MenuItem } from '../entities/menu'
import type { LineAddon, OrderLine, OrderType } from '../entities/order'
import type { AppliedDiscount } from '../entities/discount'

/**
 * Operasi keranjang murni (tanpa efek samping). Store Zustand memanggil ini
 * lalu menyimpan hasilnya, jadi aturannya mudah dites.
 */
/** Harga menu sesuai tipe pesanan: pesanan ojol memakai onlinePrice bila ada. */
export const priceFor = (item: Pick<MenuItem, 'price' | 'onlinePrice'>, orderType: OrderType): number =>
  orderType === 'online' && item.onlinePrice != null ? item.onlinePrice : item.price

/**
 * Saat tipe pesanan berganti, harga item menu ikut berganti (dine-in ↔ ojol).
 * Baris yang harganya sudah diubah kasir dibiarkan.
 */
export function repriceForOrderType(lines: OrderLine[], menu: MenuItem[], orderType: OrderType): OrderLine[] {
  return lines.map((l) => {
    const item = l.menuItemId ? menu.find((m) => m.id === l.menuItemId) : undefined
    if (!item || l.unitPrice !== l.menuPrice) return l
    const p = priceFor(item, orderType)
    return { ...l, unitPrice: p, menuPrice: p }
  })
}

export function addMenuItem(lines: OrderLine[], item: MenuItem, orderType: OrderType = 'dine_in'): OrderLine[] {
  const price = priceFor(item, orderType)
  // Gabungkan ke baris yang sama bila item menu belum diberi add-on/ubah harga.
  const idx = lines.findIndex(
    (l) => l.menuItemId === item.id && l.addons.length === 0 && l.unitPrice === price && !l.note && !l.discount,
  )
  if (idx >= 0) return lines.map((l, i) => (i === idx ? { ...l, qty: l.qty + 1 } : l))
  return [
    ...lines,
    {
      id: uuidv7(),
      menuItemId: item.id,
      isCustom: false,
      name: item.name,
      unitPrice: price,
      menuPrice: price,
      qty: 1,
      note: null,
      addons: [],
    },
  ]
}

export function addCustomItem(lines: OrderLine[], input: { name: string; price: number; qty: number }): OrderLine[] {
  return [
    ...lines,
    {
      id: uuidv7(),
      menuItemId: null,
      isCustom: true,
      name: input.name.trim(),
      unitPrice: input.price,
      menuPrice: null,
      qty: input.qty,
      note: null,
      addons: [],
    },
  ]
}

export const changeQty = (lines: OrderLine[], lineId: string, delta: number): OrderLine[] =>
  lines.flatMap((l) => {
    if (l.id !== lineId) return [l]
    const qty = l.qty + delta
    return qty <= 0 ? [] : [{ ...l, qty }]
  })

export const setUnitPrice = (lines: OrderLine[], lineId: string, price: number): OrderLine[] =>
  lines.map((l) => (l.id === lineId ? { ...l, unitPrice: price } : l))

/** Pasang atau lepas (null) diskon satu baris. */
export const setLineDiscount = (lines: OrderLine[], lineId: string, discount: AppliedDiscount | null): OrderLine[] =>
  lines.map((l) => (l.id === lineId ? { ...l, discount } : l))

export const addAddon = (lines: OrderLine[], lineId: string, addon: LineAddon): OrderLine[] =>
  lines.map((l) => (l.id === lineId ? { ...l, addons: [...l.addons, addon] } : l))

export const removeAddon = (lines: OrderLine[], lineId: string, index: number): OrderLine[] =>
  lines.map((l) => (l.id === lineId ? { ...l, addons: l.addons.filter((_, i) => i !== index) } : l))

export const qtyOfMenuItem = (lines: OrderLine[], menuItemId: string): number =>
  lines.filter((l) => l.menuItemId === menuItemId).reduce((s, l) => s + l.qty, 0)
