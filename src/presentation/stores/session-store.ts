import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import type { AuthSession } from '@/domain/entities/auth'
import type { Device } from '@/domain/entities/device'
import { setAppMode, type AppMode } from '@/di/container'

interface SessionState {
  mode: AppMode
  auth: AuthSession | null
  device: Device | null
  deviceToken: string | null
  setMode: (m: AppMode) => void
  setAuth: (a: AuthSession | null) => void
  setTokens: (accessToken: string, refreshToken: string) => void
  setDevice: (d: Device, token: string) => void
  signOutOwner: () => void
  forgetDevice: () => void
}

/** Sesi pemilik (tenant) dan perangkat terdaftar. */
export const useSessionStore = create<SessionState>()(
  persist(
    (set) => ({
      mode: 'api',
      auth: null,
      device: null,
      deviceToken: null,
      setMode: (mode) => {
        setAppMode(mode)
        set({ mode })
      },
      setAuth: (auth) => set({ auth }),
      setTokens: (accessToken, refreshToken) => set((s) => (s.auth ? { auth: { ...s.auth, accessToken, refreshToken } } : s)),
      setDevice: (device, deviceToken) => set({ device, deviceToken }),
      signOutOwner: () => set({ auth: null }),
      forgetDevice: () => set({ device: null, deviceToken: null }),
    }),
    {
      name: 'laris.session',
      storage: createJSONStorage(() => localStorage),
      onRehydrateStorage: () => (s) => {
        if (s) setAppMode(s.mode)
      },
    },
  ),
)
