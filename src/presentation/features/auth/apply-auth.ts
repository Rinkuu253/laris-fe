import { useSessionStore } from '../../stores/session-store'
import { enterWorkspace } from '../../stores/workspace'
import type { AuthSession } from '@/domain/entities/auth'

/**
 * Simpan sesi pemilik. Bila akun kafenya berbeda dari data yang ada di perangkat
 * (tenant lain, atau pindah mode server/lokal), data kerja lama dikosongkan dulu.
 */
export async function applyAuth(a: AuthSession) {
  await enterWorkspace(useSessionStore.getState().mode, a.tenant.id)
  useSessionStore.getState().setAuth(a)
}
