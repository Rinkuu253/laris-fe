import { uuidv7 } from '@/core/lib/id'
import type { MenuItem } from '../entities/menu'
import type { LineAddon, OrderLine } from '../entities/order'

/**
 * Operasi keranjang murni (tanpa efek samping). Store Zustand memanggil ini
 * lalu menyimpan hasilnya, jadi aturannya mudah dites.
 */
export function addMenuItem(lines: OrderLine[], item: MenuItem): OrderLine[] {
  // Gabungkan ke baris yang sama bila item menu belum diberi add-on/ubah harga.
  const idx = lines.findIndex(
    (l) => l.menuItemId === item.id && l.addons.length === 0 && l.unitPrice === item.price && !l.note,
  )
  if (idx >= 0) return lines.map((l, i) => (i === idx ? { ...l, qty: l.qty + 1 } : l))
  return [
    ...lines,
    {
      id: uuidv7(),
      menuItemId: item.id,
      isCustom: false,
      name: item.name,
      unitPrice: item.price,
      menuPrice: item.price,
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

export const addAddon = (lines: OrderLine[], lineId: string, addon: LineAddon): OrderLine[] =>
  lines.map((l) => (l.id === lineId ? { ...l, addons: [...l.addons, addon] } : l))

export const removeAddon = (lines: OrderLine[], lineId: string, index: number): OrderLine[] =>
  lines.map((l) => (l.id === lineId ? { ...l, addons: l.addons.filter((_, i) => i !== index) } : l))

export const qtyOfMenuItem = (lines: OrderLine[], menuItemId: string): number =>
  lines.filter((l) => l.menuItemId === menuItemId).reduce((s, l) => s + l.qty, 0)
