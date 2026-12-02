import { afterEach, describe, expect, it, vi } from 'vitest'
import { BluetoothPrinter } from './bluetooth-printer'
import { encodeEscPos } from './escpos'
import type { ReceiptLine } from '@/domain/services/printer'

const lines: ReceiptLine[] = [
  { kind: 'text', text: 'KOPI MAT', align: 'center', bold: true, big: true },
  { kind: 'divider' },
  { kind: 'pair', left: 'Kopi Susu Gula Aren', right: '44.000' },
  { kind: 'pair', left: 'TOTAL', right: '44.000', bold: true },
  { kind: 'feed', lines: 3 },
]

function fakeDevice(opts: { failFirstWrite?: boolean } = {}) {
  const writes: Uint8Array[] = []
  let failed = false
  const gatt = {
    connected: false,
    async connect() {
      gatt.connected = true
      return gatt
    },
    disconnect() {
      gatt.connected = false
    },
    async getPrimaryService(uuid: number | string) {
      if (uuid !== 0x18f0) throw new Error('no service')
      return {
        uuid: '18f0',
        async getCharacteristic(c: number | string) {
          if (c !== 0x2af1) throw new Error('no char')
          return ch
        },
        async getCharacteristics() {
          return [ch]
        },
      }
    },
    async getPrimaryServices() {
      return []
    },
  }
  const ch = {
    uuid: '2af1',
    properties: { write: true, writeWithoutResponse: true },
    async writeValueWithoutResponse(v: Uint8Array) {
      if (opts.failFirstWrite && !failed) {
        failed = true
        gatt.connected = false
        throw new Error('GATT disconnected')
      }
      writes.push(v)
    },
    async writeValue(v: Uint8Array) {
      writes.push(v)
    },
  }
  const device = Object.assign(new EventTarget(), { id: 'dev-1', name: 'RPP02N', gatt })
  return { device, writes }
}

afterEach(() => vi.unstubAllGlobals())

describe('BluetoothPrinter', () => {
  it('mengirim ESC/POS dalam potongan maksimal 20 byte, utuh dan berurutan', async () => {
    const { device, writes } = fakeDevice()
    vi.stubGlobal('navigator', { bluetooth: { requestDevice: async () => device } })
    vi.stubGlobal('localStorage', { setItem() {}, getItem: () => null })
    const p = new BluetoothPrinter()
    expect(await p.connect()).toBe('RPP02N')
    await p.print(lines)
    expect(writes.every((w) => w.length <= 20)).toBe(true)
    const all = new Uint8Array(writes.flatMap((w) => Array.from(w)))
    expect(all).toEqual(encodeEscPos(lines))
  })

  it('menyambung ulang dan mengirim ulang bila koneksi putus di tengah', async () => {
    const { device, writes } = fakeDevice({ failFirstWrite: true })
    vi.stubGlobal('navigator', { bluetooth: { requestDevice: async () => device } })
    vi.stubGlobal('localStorage', { setItem() {}, getItem: () => null })
    const p = new BluetoothPrinter()
    await p.connect()
    await p.print(lines)
    expect(new Uint8Array(writes.flatMap((w) => Array.from(w)))).toEqual(encodeEscPos(lines))
  })

  it('memakai printer tersimpan tanpa dialog lewat getDevices', async () => {
    const { device, writes } = fakeDevice()
    const requestDevice = vi.fn()
    vi.stubGlobal('navigator', { bluetooth: { requestDevice, getDevices: async () => [device] } })
    vi.stubGlobal('localStorage', { setItem() {}, getItem: () => JSON.stringify({ id: 'dev-1', name: 'RPP02N' }) })
    const p = new BluetoothPrinter()
    await p.print(lines)
    expect(requestDevice).not.toHaveBeenCalled()
    expect(writes.length).toBeGreaterThan(0)
  })
})
