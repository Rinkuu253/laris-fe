import { hashPin, safeEqual } from '@/core/lib/crypto'
import type { Employee } from '../entities/employee'

export const MAX_PIN_ATTEMPTS = 5
export const LOCK_MS = 5 * 60 * 1000

/** PIN dicek lokal (offline) dengan hash dari server. */
export async function verifyPin(employee: Employee, pin: string): Promise<boolean> {
  if (!employee.active) return false
  const hash = await hashPin(pin, employee.pinSalt)
  return safeEqual(hash, employee.pinHash)
}
