import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import type { Role } from '@/domain/entities/employee'
import { LOCK_MS, MAX_PIN_ATTEMPTS } from '@/domain/usecases/verify-pin'

export interface ActiveCashier {
  id: string
  name: string
  role: Role
}

/**
 * Sesi karyawan di server (mode server saja). `id` null = login terjadi saat offline dan
 * belum diklaim; `startedAt` = waktu PIN dimasukkan, dipakai untuk "login terakhir menang".
 */
export interface CashierSession {
  id: string | null
  startedAt: string
}

interface CashierState {
  cashier: ActiveCashier | null
  session: CashierSession | null
  /** Sesi yang sudah keluar di perangkat tetapi belum sempat diakhiri di server (offline). */
  pendingEnds: string[]
  /** Pesan di layar PIN saat karyawan dikeluarkan dari perangkat ini (mis. masuk di perangkat lain). */
  notice: string | null
  shiftId: string | null
  shiftOpenedAt: string | null
  failedAttempts: number
  lockedUntil: number
  signIn: (c: ActiveCashier, session?: CashierSession | null) => void
  setSessionId: (id: string) => void
  setShift: (id: string, openedAt: string) => void
  registerFailure: () => void
  lock: () => void
  signOut: () => void
  /** Sesi sudah diakhiri dari tempat lain: kunci layar tanpa mengakhiri lagi di server. */
  kick: (notice: string) => void
  clearNotice: () => void
  dropPendingEnd: (id: string) => void
}

const queueEnd = (s: CashierState) => (s.session?.id ? [...s.pendingEnds, s.session.id] : s.pendingEnds)

/** Karyawan yang sedang bertugas di perangkat ini (masuk lewat PIN). */
export const useCashierStore = create<CashierState>()(
  persist(
    (set, get) => ({
      cashier: null,
      session: null,
      pendingEnds: [],
      notice: null,
      shiftId: null,
      shiftOpenedAt: null,
      failedAttempts: 0,
      lockedUntil: 0,
      signIn: (cashier, session = null) =>
        set((s) => ({ cashier, session, failedAttempts: 0, notice: null, pendingEnds: s.session?.id && s.session.id !== session?.id ? queueEnd(s) : s.pendingEnds })),
      setSessionId: (id) => set((s) => (s.session ? { session: { ...s.session, id } } : s)),
      setShift: (shiftId, shiftOpenedAt) => set({ shiftId, shiftOpenedAt }),
      registerFailure: () => {
        const n = get().failedAttempts + 1
        set(n >= MAX_PIN_ATTEMPTS ? { failedAttempts: 0, lockedUntil: Date.now() + LOCK_MS } : { failedAttempts: n })
      },
      /** Kunci layar: karyawan keluar, shift tetap terbuka. */
      lock: () => set((s) => ({ cashier: null, session: null, pendingEnds: queueEnd(s) })),
      signOut: () => set((s) => ({ cashier: null, session: null, pendingEnds: queueEnd(s), shiftId: null, shiftOpenedAt: null })),
      kick: (notice) => set({ cashier: null, session: null, notice }),
      clearNotice: () => set({ notice: null }),
      dropPendingEnd: (id) => set((s) => ({ pendingEnds: s.pendingEnds.filter((x) => x !== id) })),
    }),
    { name: 'laris.cashier', storage: createJSONStorage(() => localStorage) },
  ),
)
