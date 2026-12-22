import { isServiceTaxName, MANUAL_TAX_PRODUCT_ID, toTaxRuleSave, type TaxRule } from '../entities/tax'
import type { AdminRepository } from '../repositories'

/**
 * Peralihan dari aturan pajak yang dulu hanya disimpan di perangkat ke aturan di server.
 * Server sumber kebenaran, kecuali aturan server masih bawaan sedangkan perangkat ini sudah diubah:
 * saat itu aturan perangkat dinaikkan dulu, supaya pungutan di kasir tidak berubah diam-diam.
 */

const key = (name: string) => name.trim().toLowerCase()

/**
 * Apakah aturan lama mencakup semua menu. Menu yang tidak tercakup tetapi lebih baru (ID UUIDv7 lebih besar)
 * daripada semua yang tercakup dianggap menu tambahan setelah aturan dibuat.
 */
function coversAll(rule: TaxRule, menuIds: string[]): boolean {
  if (!rule.productIds.includes(MANUAL_TAX_PRODUCT_ID)) return false
  if (rule.appliesToAllItems) return true
  const picked = new Set(rule.productIds)
  const newest = menuIds.filter((id) => picked.has(id)).sort().at(-1)
  const missing = menuIds.filter((id) => !picked.has(id))
  return missing.every((id) => newest !== undefined && id > newest)
}

/** Hanya aturan aktif yang memengaruhi pungutan. */
function signature(rules: TaxRule[], menuIds: string[]): string {
  const known = new Set([...menuIds, MANUAL_TAX_PRODUCT_ID])
  return rules
    .filter((r) => r.active && r.pct > 0)
    .map((r) => {
      const coverage = coversAll(r, menuIds) ? 'all' : r.productIds.filter((id) => known.has(id)).sort().join(',')
      return `${key(r.name)}|${r.pct}|${r.nature}|${coverage}`
    })
    .sort()
    .join(';')
}

const DEFAULT_SIGNATURE = ['pb1 (pajak restoran)|10|exclusive|all', 'service|5|exclusive|all'].join(';')

export function shouldUploadLegacy(legacy: TaxRule[], server: TaxRule[], menuIds: string[]): boolean {
  const fromServer = signature(server, menuIds)
  return fromServer === DEFAULT_SIGNATURE && signature(legacy, menuIds) !== fromServer
}

/** Samakan server dengan aturan perangkat. Aman diulang: pasangan dicari lewat nama. */
export async function uploadLegacyRules(admin: AdminRepository, legacy: TaxRule[], menuIds: string[]): Promise<void> {
  const server = await admin.taxRules()
  const unmatched = new Map(server.map((r) => [key(r.name), r]))
  for (const rule of legacy) {
    const all = coversAll(rule, menuIds)
    const save = toTaxRuleSave(
      { ...rule, isService: isServiceTaxName(rule.name), productIds: all ? [...menuIds, MANUAL_TAX_PRODUCT_ID] : rule.productIds },
      menuIds,
    )
    const match = unmatched.get(key(rule.name))
    if (match) {
      unmatched.delete(key(rule.name))
      await admin.updateTaxRule(match.id, save)
    } else {
      await admin.createTaxRule(save)
    }
  }
  for (const rule of unmatched.values()) await admin.deleteTaxRule(rule.id)
}
