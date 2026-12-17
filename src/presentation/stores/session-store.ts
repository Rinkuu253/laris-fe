import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import type { AuthSession } from '@/domain/entities/auth'
import type { Device } from '@/domain/entities/device'
import { allowedMode, defaultAppMode, setAppMode, type AppMode } from '@/di/container'

interface SessionState {
  mode: AppMode
  auth: AuthSession | null
  device: Device | null
  deviceToken: string | null
  setMode: (m: AppMode) => void
  setAuth: (a: AuthSession | null) => void
  setTokens: (accessToken: string, refreshToken: string) => void
  setDevice: (d: Device, token: string) => void
  /** Onboarding pemilik selesai. */
  setOnboarded: (at: string) => void
  signOutOwner: () => void
  forgetDevice: () => void
}

/** Sesi pemilik (tenant) dan perangkat terdaftar. */
export const useSessionStore = create<SessionState>()(
  persist(
    (set) => ({
      mode: defaultAppMode,
      auth: null,
      device: null,
      deviceToken: null,
      setMode: (mode) => {
        const m = allowedMode(mode)
        setAppMode(m)
        set({ mode: m })
      },
      setAuth: (auth) => set({ auth }),
      setTokens: (accessToken, refreshToken) => set((s) => (s.auth ? { auth: { ...s.auth, accessToken, refreshToken } } : s)),
      setDevice: (device, deviceToken) => set({ device, deviceToken }),
      setOnboarded: (onboardedAt) => set((s) => (s.auth ? { auth: { ...s.auth, tenant: { ...s.auth.tenant, onboardedAt } } } : s)),
      signOutOwner: () => set({ auth: null }),
      forgetDevice: () => set({ device: null, deviceToken: null }),
    }),
    {
      name: 'laris.session',
      storage: createJSONStorage(() => localStorage),
      onRehydrateStorage: () => (s) => {
        if (!s) return
        // Sesi demo lama di build yang mematikan mode demo: keluar, masuk lagi dengan akun server.
        if (s.mode === 'demo' && allowedMode('demo') !== 'demo') {
          s.signOutOwner()
          s.forgetDevice()
        }
        s.setMode(s.mode)
      },
    },
  ),
)
