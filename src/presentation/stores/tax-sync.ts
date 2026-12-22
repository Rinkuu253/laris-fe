import { container } from '@/di/container'
import type { TaxRule } from '@/domain/entities/tax'
import { shouldUploadLegacy, uploadLegacyRules } from '@/domain/usecases/tax-rules'
import { useSessionStore } from './session-store'
import { useTaxStore } from './tax-store'

/** Pasang aturan pajak dari server ke perangkat, sambil menaikkan aturan versi lama bila perlu. */
export async function applyServerTaxRules(server: TaxRule[]): Promise<void> {
  const st = useTaxStore.getState()
  if (st.source === 'local' && st.seeded) {
    const c = container()
    const menuIds = (await c.catalog.menuItems()).map((m) => m.id)
    if (st.uploading || shouldUploadLegacy(st.rules, server, menuIds)) {
      // Tanpa login pemilik, atau gagal: tetap pakai aturan lama dan coba lagi pada tarikan berikutnya.
      if (!useSessionStore.getState().auth) return
      useTaxStore.setState({ uploading: true })
      try {
        await uploadLegacyRules(c.admin, st.rules, menuIds)
        server = await c.admin.taxRules()
      } catch {
        return
      }
    }
  }
  useTaxStore.getState().setServerRules(server)
}

/** Ambil ulang dari server (halaman pengaturan, setelah menyimpan). */
export async function refreshTaxRules(): Promise<void> {
  await applyServerTaxRules(await container().admin.taxRules())
}
