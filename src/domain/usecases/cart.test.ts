import { describe, expect, it } from 'vitest'
import { addCustomItem, addMenuItem, changeQty, setUnitPrice } from './cart'
import { isPriceChanged } from './calculate-totals'
import type { MenuItem } from '../entities/menu'

const latte: MenuItem = { id: 'm3', categoryId: 'kopi', name: 'Cafe Latte', price: 25000, onlinePrice: 30000, available: true, deleted: false, addons: [] }

describe('keranjang', () => {
  it('menggabungkan item menu yang sama', () => {
    const lines = addMenuItem(addMenuItem([], latte), latte)
    expect(lines).toHaveLength(1)
    expect(lines[0].qty).toBe(2)
  })

  it('item custom tidak menunjuk ke menu', () => {
    const [l] = addCustomItem([], { name: ' Teh tarik less sugar ', price: 18000, qty: 1 })
    expect(l).toMatchObject({ isCustom: true, menuItemId: null, menuPrice: null, name: 'Teh tarik less sugar' })
  })

  it('ubah harga menandai harga diubah tanpa mengubah harga menu', () => {
    let lines = addMenuItem([], latte)
    lines = setUnitPrice(lines, lines[0].id, 20000)
    expect(isPriceChanged(lines[0])).toBe(true)
    expect(lines[0].menuPrice).toBe(25000)
  })

  it('qty 0 menghapus baris', () => {
    const lines = addMenuItem([], latte)
    expect(changeQty(lines, lines[0].id, -1)).toEqual([])
  })
})

describe('harga ojol', () => {
  it('pesanan online memakai onlinePrice dan berganti saat tipe pesanan diubah', async () => {
    const { repriceForOrderType } = await import('./cart')
    const online = addMenuItem([], latte, 'online')
    expect(online[0]).toMatchObject({ unitPrice: 30000, menuPrice: 30000 })
    expect(isPriceChanged(online[0])).toBe(false)
    const back = repriceForOrderType(online, [latte], 'dine_in')
    expect(back[0]).toMatchObject({ unitPrice: 25000, menuPrice: 25000 })
  })

  it('harga yang diubah kasir tidak ikut berganti', async () => {
    const { repriceForOrderType } = await import('./cart')
    let lines = addMenuItem([], latte)
    lines = setUnitPrice(lines, lines[0].id, 20000)
    expect(repriceForOrderType(lines, [latte], 'online')[0].unitPrice).toBe(20000)
  })
})
