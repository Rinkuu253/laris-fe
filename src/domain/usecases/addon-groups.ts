import type { AddonGroup, AddonGroupOption, MenuItem } from '../entities/menu'
import type { LineAddon } from '../entities/order'

/** Aturan pilih kategori add-on di kasir. Murni, tanpa efek samping. */

/**
 * Kategori yang ditawarkan kasir untuk satu menu (urut master). Pilihan yang habis disembunyikan,
 * kecuali sudah terpilih di baris yang sedang diubah. Kategori tanpa pilihan tersisa tidak tampil,
 * jadi kategori wajib yang habis total tidak menahan pesanan.
 */
export function groupsForItem(item: Pick<MenuItem, 'addonGroupIds'> | undefined, groups: AddonGroup[], selected: LineAddon[] = []): AddonGroup[] {
  // Salinan menu dari versi sebelumnya belum punya addonGroupIds.
  const ids = new Set(item?.addonGroupIds ?? [])
  const picked = new Set(selected.map((a) => a.addonId))
  return groups
    .filter((g) => ids.has(g.id) && !g.deleted)
    .sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name))
    .map((g) => ({ ...g, options: g.options.filter((o) => o.available || picked.has(o.id)) }))
    .filter((g) => g.options.length > 0)
}

const inGroup = (g: AddonGroup, a: LineAddon) => g.options.some((o) => o.id === a.addonId)

export const selectedCount = (g: AddonGroup, selected: LineAddon[]): number => selected.filter((a) => inGroup(g, a)).length

/** Kategori multiple sudah mencapai batas maksimal. */
export const isGroupFull = (g: AddonGroup, selected: LineAddon[]): boolean =>
  g.multiple && g.maxSelect != null && selectedCount(g, selected) >= g.maxSelect

/** Ketuk satu pilihan: pilih satu = mengganti pilihan lama; multiple = tambah/lepas sampai batas. */
export function toggleGroupOption(g: AddonGroup, option: AddonGroupOption, selected: LineAddon[]): LineAddon[] {
  const on = selected.some((a) => a.addonId === option.id)
  if (on) {
    // Pilihan tunggal yang wajib tidak bisa dikosongkan, hanya diganti.
    return g.required && !g.multiple ? selected : selected.filter((a) => a.addonId !== option.id)
  }
  if (isGroupFull(g, selected)) return selected
  const rest = g.multiple ? selected : selected.filter((a) => !inGroup(g, a))
  return [...rest, { addonId: option.id, name: option.name, price: option.price, isCustom: false }]
}

/** Kategori wajib yang belum dipilih. */
export const missingGroups = (groups: AddonGroup[], selected: LineAddon[]): AddonGroup[] =>
  groups.filter((g) => g.required && selectedCount(g, selected) === 0)
