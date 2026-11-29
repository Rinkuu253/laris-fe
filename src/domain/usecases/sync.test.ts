import { describe, expect, it } from 'vitest'
import { applyPushResults, backoffMs } from './sync'
import type { OutboxEntry } from '../entities/sync'

const entry = (id: string): OutboxEntry => ({ id, type: 'order.paid', entityId: id, payload: {}, createdAt: '', attempts: 0, nextAttemptAt: 0, status: 'pending' })

describe('antrean sinkron', () => {
  it('duplicate dan conflict dianggap terkirim, rejected butuh perhatian', () => {
    const out = applyPushResults([entry('a'), entry('b'), entry('c'), entry('d')], [
      { id: 'a', status: 'ok' },
      { id: 'b', status: 'duplicate' },
      { id: 'c', status: 'conflict' },
      { id: 'd', status: 'rejected', reason: 'total tidak sesuai' },
    ], 0)
    expect(out.map((e) => e.status)).toEqual(['sent', 'sent', 'sent', 'failed'])
    expect(out[3].lastError).toBe('total tidak sesuai')
  })

  it('entri tanpa jawaban dicoba lagi dengan jeda bertingkat', () => {
    const [e] = applyPushResults([entry('a')], [], 1000)
    expect(e.status).toBe('pending')
    expect(e.nextAttemptAt).toBe(1000 + 5000)
    expect([1, 2, 3, 4, 9].map(backoffMs)).toEqual([5000, 15000, 60000, 300000, 300000])
  })
})
