import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useSessionStore } from '../stores/session-store'
import { useCashierStore } from '../stores/cashier-store'

export function RequireOwner({ children }: { children: ReactNode }) {
  const auth = useSessionStore((s) => s.auth)
  const loc = useLocation()
  if (!auth) return <Navigate to={`/masuk?ke=${encodeURIComponent(loc.pathname)}`} replace />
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
