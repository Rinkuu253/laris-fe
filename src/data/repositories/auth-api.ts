import { z } from 'zod'
import { http } from '../api/http'
import { parseResponse } from '../api/parse'
import { authSessionSchema, type AuthSession, type LoginInput, type RegisterInput } from '@/domain/entities/auth'
import type { AuthRepository } from '@/domain/repositories'

const tokenPairSchema = z.object({ accessToken: z.string(), refreshToken: z.string() })

export class AuthApiRepository implements AuthRepository {
  async login(input: LoginInput): Promise<AuthSession> {
    const { data } = await http.post('/auth/login', input, { authMode: 'none' })
    return parseResponse(authSessionSchema, data, 'login')
  }
  async register(input: RegisterInput): Promise<AuthSession> {
    const { data } = await http.post('/auth/register', input, { authMode: 'none' })
    return parseResponse(authSessionSchema, data, 'daftar')
  }
  async logout(refreshToken: string): Promise<void> {
    await http.post('/auth/logout', { refreshToken }).catch(() => undefined)
  }
}

export async function refreshTokens(refreshToken: string) {
  const { data } = await http.post('/auth/refresh', { refreshToken }, { authMode: 'none' })
  return parseResponse(tokenPairSchema, data, 'refresh')
}
