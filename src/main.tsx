import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { App } from './App'
import { setTokenProvider } from './data/api/http'
import { refreshTokens } from './data/repositories/auth-api'
import { requestPersistentStorage } from './data/db/database'
import { useSessionStore } from './presentation/stores/session-store'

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

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
