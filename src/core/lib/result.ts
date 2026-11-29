/** Error aplikasi yang aman ditampilkan ke pengguna. */
export class AppError extends Error {
  readonly code: string
  readonly status?: number
  readonly details?: unknown
  constructor(code: string, message: string, opts: { status?: number; details?: unknown } = {}) {
    super(message)
    this.name = 'AppError'
    this.code = code
    this.status = opts.status
    this.details = opts.details
  }
}

export const isAppError = (e: unknown): e is AppError => e instanceof AppError

export const errorMessage = (e: unknown): string =>
  isAppError(e) ? e.message : e instanceof Error ? e.message : 'Terjadi kesalahan. Coba lagi.'
