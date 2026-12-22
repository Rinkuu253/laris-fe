import { describe, expect, it } from 'vitest'
import { addCustomItem, addMenuItem, changeQty, setUnitPrice } from './cart'
import { isPriceChanged } from './calculate-totals'
import type { MenuItem } from '../entities/menu'

const latte: MenuItem = { id: 'm3', categoryId: 'kopi', name: 'Cafe Latte', price: 25000, onlinePrice: 30000, available: true, deleted: false, addons: [], addonIds: [], addonGroupIds: [] }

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

describe('diskon dan add-on bersama', () => {
  it('baris berdiskon tidak digabung dengan tambahan baru', async () => {
    const { setLineDiscount } = await import('./cart')
    let lines = addMenuItem([], latte)
    lines = setLineDiscount(lines, lines[0].id, { discountId: null, name: 'Teman', kind: 'amount', value: 5000, maxAmount: null })
    lines = addMenuItem(lines, latte)
    expect(lines).toHaveLength(2)
  })

  it('add-on bersama tampil sesuai urutan master, yang habis disembunyikan', async () => {
    const { addonsForItem } = await import('../entities/menu')
    const shared = [
      { id: 'oat', name: 'Oat milk', price: 6000, available: true, sort: 2, deleted: false },
      { id: 'shot', name: 'Extra shot', price: 5000, available: true, sort: 1, deleted: false },
      { id: 'soy', name: 'Soy', price: 6000, available: false, sort: 3, deleted: false },
    ]
    const item = { ...latte, addonIds: ['oat', 'shot', 'soy', 'gone'], addons: [{ id: 'x', name: 'Khusus', price: 1000 }] }
    expect(addonsForItem(item, shared).map((a) => a.name)).toEqual(['Extra shot', 'Oat milk', 'Khusus'])
  })

  it('addConfiguredMenuItem menyimpan add-on, harga nego, diskon, dan catatan serta bisa diubah ulang', async () => {
    const { addConfiguredMenuItem, updateLine } = await import('./cart')
    const lines = addConfiguredMenuItem([], {
      item: latte,
      orderType: 'dine_in',
      qty: 2,
      unitPrice: 20000,
      addons: [{ addonId: 'shot', name: 'Extra shot', price: 5000, isCustom: false }],
      discount: { discountId: 'd1', name: 'Happy hour', kind: 'amount', value: 5000, maxAmount: null },
      note: 'Es dipisah',
    })
    expect(lines).toHaveLength(1)
    expect(lines[0]).toMatchObject({ qty: 2, unitPrice: 20000, menuPrice: 25000, note: 'Es dipisah' })
    const edited = updateLine(lines, lines[0].id, {
      qty: 3,
      unitPrice: 25000,
      addons: [],
      discount: null,
      note: 'Less sugar',
    })
    expect(edited[0]).toMatchObject({ qty: 3, unitPrice: 25000, addons: [], discount: null, note: 'Less sugar' })
  })
})

describe('hak akses peran', () => {
  it('memisahkan akses pemilik, supervisor, dan kasir', async () => {
    const { canAccessAdminRoute, canEditReceiptSettings } = await import('../entities/employee')
    expect(canAccessAdminRoute('pemilik', '/admin/pembayaran')).toBe(true)
    expect(canEditReceiptSettings('pemilik')).toBe(true)

    expect(canAccessAdminRoute('supervisor', '/admin/menu')).toBe(true)
    expect(canAccessAdminRoute('supervisor', '/admin/rekap')).toBe(true)
    expect(canAccessAdminRoute('supervisor', '/admin/struk')).toBe(true)
    expect(canAccessAdminRoute('supervisor', '/admin/pembayaran')).toBe(false)
    expect(canAccessAdminRoute('supervisor', '/admin/karyawan')).toBe(false)
    expect(canAccessAdminRoute('supervisor', '/admin/perangkat')).toBe(false)
    expect(canAccessAdminRoute('supervisor', '/admin/outlet')).toBe(false)
    expect(canEditReceiptSettings('supervisor')).toBe(false)

    expect(canAccessAdminRoute('kasir', '/admin/rekap')).toBe(true)
    expect(canAccessAdminRoute('kasir', '/admin/member')).toBe(true)
    expect(canAccessAdminRoute('kasir', '/admin/struk')).toBe(true)
    expect(canAccessAdminRoute('kasir', '/admin/menu')).toBe(false)
    expect(canAccessAdminRoute('kasir', '/admin')).toBe(false)
    expect(canEditReceiptSettings('kasir')).toBe(false)
  })
})
