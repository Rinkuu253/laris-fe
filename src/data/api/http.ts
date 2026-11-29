import axios, { AxiosError, type AxiosInstance, type InternalAxiosRequestConfig } from 'axios'
import { env } from '@/core/config/env'
import { AppError } from '@/core/lib/result'

export type AuthMode = 'owner' | 'device' | 'none'

declare module 'axios' {
  interface AxiosRequestConfig {
    /** Token mana yang dipasang. Bawaan: owner. */
    authMode?: AuthMode
    _retried?: boolean
  }
}

export interface TokenProvider {
  ownerToken(): string | null
  deviceToken(): string | null
  /** Perbarui access token; kembalikan token baru atau null bila sesi berakhir. */
  refreshOwner(): Promise<string | null>
  onUnauthorized(): void
}

let tokens: TokenProvider = {
  ownerToken: () => null,
  deviceToken: () => null,
  refreshOwner: async () => null,
  onUnauthorized: () => {},
}

export const setTokenProvider = (p: TokenProvider) => {
  tokens = p
}

/** Instance Axios tunggal. Membuka envelope { data } dan memetakan { error } ke AppError. */
export const http: AxiosInstance = axios.create({
  baseURL: env.apiBaseUrl,
  timeout: 15_000,
  headers: { 'Content-Type': 'application/json' },
})

http.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  const mode = config.authMode ?? 'owner'
  if (mode === 'owner') {
    const t = tokens.ownerToken()
    if (t) config.headers.set('Authorization', `Bearer ${t}`)
  } else if (mode === 'device') {
    const t = tokens.deviceToken()
    if (t) config.headers.set('Authorization', `Device ${t}`)
  }
  return config
})

http.interceptors.response.use(
  (res) => {
    if (res.data && typeof res.data === 'object' && 'data' in res.data) res.data = res.data.data
    return res
  },
  async (error: AxiosError<{ error?: { code?: string; message?: string; details?: unknown } }>) => {
    const config = error.config
    const status = error.response?.status
    if (status === 401 && config && (config.authMode ?? 'owner') === 'owner' && !config._retried && !config.url?.startsWith('/auth/')) {
      config._retried = true
      const fresh = await tokens.refreshOwner().catch(() => null)
      if (fresh) return http.request(config)
      tokens.onUnauthorized()
    }
    throw toAppError(error)
  },
)

export function toAppError(error: AxiosError<{ error?: { code?: string; message?: string; details?: unknown } }>): AppError {
  if (!error.response) {
    return new AppError('NETWORK', 'Tidak bisa terhubung ke server. Periksa internet.', { details: error.message })
  }
  const body = error.response.data?.error
  const status = error.response.status
  const fallback: Record<number, string> = {
    400: 'Data yang dikirim belum benar.',
    401: 'Sesi berakhir. Silakan masuk lagi.',
    403: 'Anda tidak punya akses untuk ini.',
    404: 'Data tidak ditemukan.',
    409: 'Data bentrok dengan yang sudah ada.',
    422: 'Data yang dikirim belum benar.',
  }
  return new AppError(body?.code ?? `HTTP_${status}`, body?.message ?? fallback[status] ?? 'Server sedang bermasalah. Coba lagi.', {
    status,
    details: body?.details,
  })
}
