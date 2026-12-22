import { uuidv7 } from '@/core/lib/id'
import { toLocalIso } from '@/core/lib/date'
import { newOutboxEntry } from './outbox'
import type { Shift } from '../entities/shift'
import type { ShiftRepository } from '../repositories'

export async function openShift(
  repo: ShiftRepository,
  input: { employeeId: string; deviceId: string; openingCash: number },
): Promise<Shift> {
  const now = new Date()
  const shift: Shift = {
    id: uuidv7(now.getTime()),
    employeeId: input.employeeId,
    deviceId: input.deviceId,
    openedAt: toLocalIso(now),
    openingCash: input.openingCash,
    openingCashSynced: input.openingCash,
    closedAt: null,
    closingCash: null,
    expectedCash: null,
    difference: null,
  }
  const payload = { id: shift.id, employeeId: shift.employeeId, deviceId: shift.deviceId, openedAt: shift.openedAt, openingCash: shift.openingCash }
  await repo.open(shift, newOutboxEntry('shift.opened', shift.id, payload, now.getTime()))
  return shift
}

export async function closeShift(
  repo: ShiftRepository,
  shift: Shift,
  input: { closingCash: number; expectedCash: number },
): Promise<Shift> {
  await repo.updateOpeningCash(shift.id, shift.openingCash)
  await commitOpeningCash(repo, shift.id, shift.employeeId)
  const now = new Date()
  const closedAt = toLocalIso(now)
  const difference = input.closingCash - input.expectedCash
  const closed: Shift = {
    ...shift,
    closedAt,
    closingCash: input.closingCash,
    expectedCash: input.expectedCash,
    difference,
  }
  const payload = { id: closed.id, closedAt, closingCash: input.closingCash, expectedCash: input.expectedCash, difference }
  await repo.close(closed, newOutboxEntry('shift.closed', closed.id, payload, now.getTime()))
  return closed
}

/** Kirim perubahan modal awal (diubah di Rekap Kas) ke server, sekali per nilai akhir. */
export async function commitOpeningCash(repo: ShiftRepository, shiftId: string, employeeId: string | null = null): Promise<void> {
  await repo.commitOpeningCash(shiftId, (shift) => {
    const id = uuidv7()
    const payload = { id, shiftId, employeeId: employeeId ?? shift.employeeId, openingCash: shift.openingCash, changedAt: toLocalIso() }
    return newOutboxEntry('shift.opening_cash_changed', id, payload)
  })
}
