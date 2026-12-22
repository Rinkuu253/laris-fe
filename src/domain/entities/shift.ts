import { z } from 'zod'

export interface Shift {
  id: string
  employeeId: string
  deviceId: string
  openedAt: string
  openingCash: number
  /** Modal awal yang terakhir dikirim ke server; kosong di data versi lama. */
  openingCashSynced?: number
  closedAt: string | null
  closingCash: number | null
  expectedCash: number | null
  difference: number | null
}

export const openShiftInputSchema = z.object({
  openingCash: z.number().int().min(0, 'Modal tidak boleh negatif').max(100_000_000),
})
