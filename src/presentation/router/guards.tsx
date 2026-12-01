import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useSessionStore } from '../stores/session-store'
import { useCashierStore } from '../stores/cashier-store'
import { canManage } from '@/domain/entities/employee'

/**
 * Area pemilik (/admin): butuh login akun kafe DAN PIN pemilik atau supervisor di perangkat ini.
 * Login akun kafe tetap tersimpan di perangkat kasir, jadi tanpa cek PIN kasir bisa membuka /admin lewat URL.
 */
export function RequireOwner({ children }: { children: ReactNode }) {
  const auth = useSessionStore((s) => s.auth)
  const device = useSessionStore((s) => s.device)
  const role = useCashierStore((s) => s.cashier?.role)
  const loc = useLocation()
  const ke = encodeURIComponent(loc.pathname)
  if (!auth) return <Navigate to={`/masuk?ke=${ke}`} replace />
  if (!device) return <Navigate to="/masuk" replace />
  if (!canManage(role)) return <Navigate to={`/pin?ke=${ke}`} replace />
  return <>{children}</>
}

export function RequireDevice({ children }: { children: ReactNode }) {
  const device = useSessionStore((s) => s.device)
  if (!device) return <Navigate to="/masuk" replace />
  return <>{children}</>
}

export function RequireCashier({ children }: { children: ReactNode }) {
  const device = useSessionStore((s) => s.device)
  const { cashier, shiftId } = useCashierStore()
  if (!device) return <Navigate to="/masuk" replace />
  if (!cashier || !shiftId) return <Navigate to="/pin" replace />
  return <>{children}</>
}

export function HomeRedirect() {
  const device = useSessionStore((s) => s.device)
  const { cashier, shiftId } = useCashierStore()
  if (!device) return <Navigate to="/masuk" replace />
  return <Navigate to={cashier && shiftId ? '/kasir' : '/pin'} replace />
}
