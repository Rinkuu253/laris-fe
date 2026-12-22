import { describe, expect, it } from 'vitest'
import type { AddonGroup } from '../entities/menu'
import type { LineAddon } from '../entities/order'
import { groupsForItem, isGroupFull, missingGroups, toggleGroupOption } from './addon-groups'

const opt = (id: string, price = 0, available = true) => ({ id, name: id, price, available })
const group = (p: Partial<AddonGroup>): AddonGroup => ({
  id: 'g', name: 'G', required: false, multiple: false, maxSelect: null, options: [opt('a'), opt('b', 3000), opt('c')], sort: 1, deleted: false, ...p,
})
const ids = (xs: LineAddon[]) => xs.map((x) => x.addonId)
const pick = (g: AddonGroup, ...names: string[]) =>
  names.reduce<LineAddon[]>((sel, n) => toggleGroupOption(g, g.options.find((o) => o.id === n)!, sel), [])

describe('kategori add-on', () => {
  it('pilih satu: mengganti pilihan lama, add-on lain tidak tersentuh', () => {
    const g = group({ required: true })
    const other = { addonId: 'shot', name: 'Shot', price: 5000, isCustom: false }
    const sel = toggleGroupOption(g, g.options[1], toggleGroupOption(g, g.options[0], [other]))
    expect(ids(sel)).toEqual(['shot', 'b'])
    expect(sel[1].price).toBe(3000)
  })
  it('pilih satu: yang wajib tidak bisa dikosongkan, yang opsional bisa', () => {
    expect(ids(pick(group({ required: true }), 'a', 'a'))).toEqual(['a'])
    expect(pick(group({}), 'a', 'a')).toEqual([])
  })
  it('multiple: tanpa batas bebas, dengan batas berhenti di maksimal', () => {
    expect(ids(pick(group({ multiple: true }), 'a', 'b', 'c'))).toEqual(['a', 'b', 'c'])
    const g = group({ multiple: true, maxSelect: 2 })
    expect(ids(pick(g, 'a', 'b', 'c'))).toEqual(['a', 'b'])
    expect(isGroupFull(g, pick(g, 'a', 'b'))).toBe(true)
    expect(ids(pick(g, 'a', 'b', 'a', 'c'))).toEqual(['b', 'c'])
  })
  it('kategori wajib yang belum dipilih terdeteksi', () => {
    const g = group({ required: true, multiple: true })
    expect(missingGroups([g, group({ id: 'o' })], [])).toEqual([g])
    expect(missingGroups([g], pick(g, 'c'))).toEqual([])
  })
  it('kategori untuk menu: urut master, pilihan habis disembunyikan kecuali sudah terpilih', () => {
    const g1 = group({ id: 'g1', sort: 2, options: [opt('a'), opt('b', 0, false)] })
    const habis = group({ id: 'g2', required: true, options: [opt('x', 0, false)] })
    const g3 = group({ id: 'g3', sort: 1 })
    const item = { addonGroupIds: ['g1', 'g2', 'g3', 'hilang'] }
    const all = [g1, habis, g3, group({ id: 'lain' })]
    expect(groupsForItem(item, all).map((g) => g.id)).toEqual(['g3', 'g1'])
    expect(groupsForItem(item, all)[1].options.map((o) => o.id)).toEqual(['a'])
    const selected = [{ addonId: 'b', name: 'b', price: 0, isCustom: false }]
    expect(groupsForItem(item, all, selected)[1].options.map((o) => o.id)).toEqual(['a', 'b'])
    // Salinan menu lama tanpa addonGroupIds.
    expect(groupsForItem({} as never, all)).toEqual([])
  })
})
