import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useSessionStore } from '../stores/session-store'
import { useCashierStore } from '../stores/cashier-store'
import { canAccessAdminRoute } from '@/domain/entities/employee'
import { needsOnboarding } from '@/domain/entities/auth'

/**
 * Area kelola (/admin/*): cek login akun kafe + hak akses sesuai peran (Pemilik / Supervisor / Kasir).
 * Kasir hanya boleh membuka /admin/rekap, /admin/member, dan /admin/struk (printer saja).
 */
export function RequireOwner({ children }: { children: ReactNode }) {
  const auth = useSessionStore((s) => s.auth)
  const device = useSessionStore((s) => s.device)
  const cashier = useCashierStore((s) => s.cashier)
  const loc = useLocation()
  const ke = encodeURIComponent(loc.pathname)
  if (!auth) return <Navigate to={`/masuk?ke=${ke}`} replace />
  if (needsOnboarding(auth)) return <Navigate to="/mulai" replace />
  if (!device) return <Navigate to="/masuk" replace />
  if (!cashier) return <Navigate to={`/pin?ke=${ke}`} replace />
  if (!canAccessAdminRoute(cashier.role, loc.pathname)) return <Navigate to="/kasir" replace />
  return <>{children}</>
}

/** Onboarding pemilik: cukup login akun kafe. Akun yang sudah selesai diarahkan ke beranda. */
export function RequireOnboarding({ children }: { children: ReactNode }) {
  const auth = useSessionStore((s) => s.auth)
  if (!auth) return <Navigate to="/masuk" replace />
  if (!needsOnboarding(auth)) return <Navigate to="/" replace />
  return <>{children}</>
}

export function RequireDevice({ children }: { children: ReactNode }) {
  const device = useSessionStore((s) => s.device)
  const auth = useSessionStore((s) => s.auth)
  if (needsOnboarding(auth)) return <Navigate to="/mulai" replace />
  if (!device) return <Navigate to="/masuk" replace />
  return <>{children}</>
}

export function RequireCashier({ children }: { children: ReactNode }) {
  const device = useSessionStore((s) => s.device)
  const auth = useSessionStore((s) => s.auth)
  const { cashier, shiftId } = useCashierStore()
  if (needsOnboarding(auth)) return <Navigate to="/mulai" replace />
  if (!device) return <Navigate to="/masuk" replace />
  if (!cashier || !shiftId) return <Navigate to="/pin" replace />
  return <>{children}</>
}

export function HomeRedirect() {
  const device = useSessionStore((s) => s.device)
  const auth = useSessionStore((s) => s.auth)
  const { cashier, shiftId } = useCashierStore()
  if (needsOnboarding(auth)) return <Navigate to="/mulai" replace />
  if (!device) return <Navigate to="/masuk" replace />
  return <Navigate to={cashier && shiftId ? '/kasir' : '/pin'} replace />
}
