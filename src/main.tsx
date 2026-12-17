import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { App } from './App'
import { setTokenProvider } from './data/api/http'
import { refreshTokens } from './data/repositories/auth-api'
import { requestPersistentStorage } from './data/db/database'
import { useSessionStore } from './presentation/stores/session-store'
import { enterWorkspace, refreshOnboardingStatus } from './presentation/stores/workspace'

// Sambungkan token dari store ke Axios tanpa membuat lapisan data bergantung pada UI.
setTokenProvider({
  ownerToken: () => useSessionStore.getState().auth?.accessToken ?? null,
  deviceToken: () => useSessionStore.getState().deviceToken,
  refreshOwner: async () => {
    const rt = useSessionStore.getState().auth?.refreshToken
    if (!rt) return null
    const t = await refreshTokens(rt)
    useSessionStore.getState().setTokens(t.accessToken, t.refreshToken)
    return t.accessToken
  },
  onUnauthorized: () => useSessionStore.getState().signOutOwner(),
})

void requestPersistentStorage()

/** Perangkat dari versi lama: pastikan data kerja milik akun yang sedang masuk sebelum layar tampil. */
async function boot() {
  const { auth, mode } = useSessionStore.getState()
  if (auth) await enterWorkspace(mode, auth.tenant.id).catch(() => undefined)
}

void boot().finally(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
  // Tanpa menunggu jaringan: bila akun ternyata belum onboarding, guard mengarahkan ke /mulai.
  void refreshOnboardingStatus()
})
