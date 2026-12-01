import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'

export type ThemePref = 'light' | 'dark' | 'system'
export type Lang = 'id' | 'en'

interface PrefsState {
  theme: ThemePref
  lang: Lang
  setTheme: (t: ThemePref) => void
  setLang: (l: Lang) => void
}

/** Preferensi tampilan per perangkat: tema dan bahasa. */
export const usePrefsStore = create<PrefsState>()(
  persist(
    (set) => ({
      theme: 'system',
      lang: 'id',
      setTheme: (theme) => set({ theme }),
      setLang: (lang) => set({ lang }),
    }),
    { name: 'laris-prefs', storage: createJSONStorage(() => localStorage) },
  ),
)
