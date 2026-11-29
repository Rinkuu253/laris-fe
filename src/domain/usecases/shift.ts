import { uuidv7 } from '@/core/lib/id'
import { toLocalIso } from '@/core/lib/date'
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
    closedAt: null,
    closingCash: null,
    expectedCash: null,
    difference: null,
  }
  await repo.open(shift, {
    id: uuidv7(now.getTime()),
    type: 'shift.opened',
    entityId: shift.id,
    payload: { id: shift.id, employeeId: shift.employeeId, deviceId: shift.deviceId, openedAt: shift.openedAt, openingCash: shift.openingCash },
    createdAt: shift.openedAt,
    attempts: 0,
    nextAttemptAt: 0,
    status: 'pending',
  })
  return shift
}
