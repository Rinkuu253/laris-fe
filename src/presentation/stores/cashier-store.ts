import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import type { Role } from '@/domain/entities/employee'
import { LOCK_MS, MAX_PIN_ATTEMPTS } from '@/domain/usecases/verify-pin'

export interface ActiveCashier {
  id: string
  name: string
  role: Role
}

interface CashierState {
  cashier: ActiveCashier | null
  shiftId: string | null
  shiftOpenedAt: string | null
  failedAttempts: number
  lockedUntil: number
  signIn: (c: ActiveCashier) => void
  setShift: (id: string, openedAt: string) => void
  registerFailure: () => void
  lock: () => void
  signOut: () => void
}

/** Karyawan yang sedang bertugas di perangkat ini (masuk lewat PIN). */
export const useCashierStore = create<CashierState>()(
  persist(
    (set, get) => ({
      cashier: null,
      shiftId: null,
      shiftOpenedAt: null,
      failedAttempts: 0,
      lockedUntil: 0,
      signIn: (cashier) => set({ cashier, failedAttempts: 0 }),
      setShift: (shiftId, shiftOpenedAt) => set({ shiftId, shiftOpenedAt }),
      registerFailure: () => {
        const n = get().failedAttempts + 1
        set(n >= MAX_PIN_ATTEMPTS ? { failedAttempts: 0, lockedUntil: Date.now() + LOCK_MS } : { failedAttempts: n })
      },
      /** Kunci layar: karyawan keluar, shift tetap terbuka. */
      lock: () => set({ cashier: null }),
      signOut: () => set({ cashier: null, shiftId: null, shiftOpenedAt: null }),
    }),
    { name: 'laris.cashier', storage: createJSONStorage(() => localStorage) },
  ),
)
