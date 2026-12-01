const apiBaseUrl = import.meta.env.VITE_API_BASE_URL as string | undefined

export const env = {
  apiBaseUrl: apiBaseUrl || '/api/v1',
  /**
   * false bila VITE_API_BASE_URL kosong: aplikasi jalan penuh di perangkat
   * (IndexedDB) tanpa backend, misalnya untuk demo di Vercel.
   */
  apiEnabled: Boolean(apiBaseUrl),
  appVersion: '0.1.0',
} as const
