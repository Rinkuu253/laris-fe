import { z } from 'zod'
import { http } from '../api/http'
import { parseResponse } from '../api/parse'
import { authSessionSchema, onboardingStatusSchema, type AuthSession, type LoginInput, type RegisterInput } from '@/domain/entities/auth'
import { publicConfigSchema } from '@/domain/entities/employee-session'
import { employeeSchema, type OwnerSetupInput } from '@/domain/entities/employee'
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
  async onboardingStatus() {
    const { data } = await http.get('/onboarding')
    return parseResponse(onboardingStatusSchema, data, 'onboarding')
  }
  async setOwnerPin(input: OwnerSetupInput) {
    const { data } = await http.put('/onboarding/owner', input)
    // Respons tanpa hash PIN; hash sampai ke perangkat lewat /sync/pull.
    return parseResponse(employeeSchema.extend({ pinHash: z.string().default(''), pinSalt: z.string().default('') }), data, 'pemilik')
  }
  async completeOnboarding() {
    const { data } = await http.post('/onboarding/complete')
    return parseResponse(z.object({ onboardedAt: z.string() }), data, 'onboarding')
  }
  async publicConfig() {
    const { data } = await http.get('/config', { authMode: 'none' })
    return parseResponse(publicConfigSchema, data, 'konfigurasi')
  }
}

export async function refreshTokens(refreshToken: string) {
  const { data } = await http.post('/auth/refresh', { refreshToken }, { authMode: 'none' })
  return parseResponse(tokenPairSchema, data, 'refresh')
}
