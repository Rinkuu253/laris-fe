import { afterEach, describe, expect, it, vi } from 'vitest'
import { BluetoothPrinter } from './bluetooth-printer'
import { encodeEscPos } from './escpos'
import type { ReceiptLine } from '@/domain/services/printer'
import { isAppError } from '@/core/lib/result'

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

function fakeSerialPort(opts: { failOpens?: number; failFirstWrite?: boolean } = {}) {
  const writes: Uint8Array[] = []
  let opened = false
  let openAttempts = 0
  let failedWrite = false
  const target = new EventTarget()
  const port = Object.defineProperties(target, {
    readable: { get: () => null },
    writable: {
      get: () =>
        opened
          ? {
              getWriter: () => ({
                async write(chunk: Uint8Array) {
                  if (opts.failFirstWrite && !failedWrite) {
                    failedWrite = true
                    opened = false
                    throw new Error('NetworkError: Bluetooth link dropped')
                  }
                  writes.push(chunk)
                },
                releaseLock() {},
              }),
            }
          : null,
    },
    getInfo: { value: () => ({ bluetoothServiceClassId: '00001101-0000-1000-8000-00805f9b34fb' }) },
    open: {
      value: async () => {
        openAttempts++
        if (opts.failOpens && openAttempts <= opts.failOpens) {
          const err = new Error('Failed to open serial port')
          err.name = 'NetworkError'
          throw err
        }
        opened = true
      },
    },
    close: {
      value: async () => {
        opened = false
      },
    },
  })
  return { port: port as unknown as SerialPort, writes, isOpened: () => opened, getOpenAttempts: () => openAttempts }
}

afterEach(() => vi.unstubAllGlobals())

describe('BluetoothPrinter', () => {
  it('mengirim ESC/POS lewat BLE dalam potongan maksimal 20 byte, utuh dan berurutan', async () => {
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

  it('menyambung ulang BLE dan mengirim ulang bila koneksi putus di tengah', async () => {
    const { device, writes } = fakeDevice({ failFirstWrite: true })
    vi.stubGlobal('navigator', { bluetooth: { requestDevice: async () => device } })
    vi.stubGlobal('localStorage', { setItem() {}, getItem: () => null })
    const p = new BluetoothPrinter()
    await p.connect()
    await p.print(lines)
    expect(new Uint8Array(writes.flatMap((w) => Array.from(w)))).toEqual(encodeEscPos(lines))
  })

  it('memakai printer BLE tersimpan tanpa dialog lewat getDevices', async () => {
    const { device, writes } = fakeDevice()
    const requestDevice = vi.fn()
    vi.stubGlobal('navigator', { bluetooth: { requestDevice, getDevices: async () => [device] } })
    vi.stubGlobal('localStorage', { setItem() {}, getItem: () => JSON.stringify({ id: 'dev-1', name: 'RPP02N' }) })
    const p = new BluetoothPrinter()
    await p.print(lines)
    expect(requestDevice).not.toHaveBeenCalled()
    expect(writes.length).toBeGreaterThan(0)
  })

  it('menyimpan dan mencetak ESC/POS lewat Bluetooth Klasik SPP (Web Serial) di tablet Android', async () => {
    const { port, writes, isOpened } = fakeSerialPort()
    const saved: Record<string, string> = {}
    vi.stubGlobal('navigator', {
      serial: {
        requestPort: async () => port,
        getPorts: async () => [port],
      },
    })
    vi.stubGlobal('localStorage', {
      setItem: (k: string, v: string) => {
        saved[k] = v
      },
      getItem: (k: string) => saved[k] ?? null,
    })
    const p = new BluetoothPrinter()
    p.configure({ transport: 'spp' })
    // Pilih printer menyimpan port seketika walau printer belum dinyalakan saat pengaturan disimpan.
    expect(await p.connect()).toBe('Printer Bluetooth (SPP)')
    expect(p.isConnected()).toBe(true)
    expect(isOpened()).toBe(false)

    await p.print(lines)
    expect(new Uint8Array(writes.flatMap((w) => Array.from(w)))).toEqual(encodeEscPos(lines))
    // Soket RFCOMM ditutup kembali setelah selesai agar hemat baterai dan siap sambung ulang.
    expect(isOpened()).toBe(false)
  })

  it('memulihkan printer Bluetooth Klasik SPP tanpa dialog lewat navigator.serial.getPorts', async () => {
    const { port, writes } = fakeSerialPort()
    const requestPort = vi.fn()
    vi.stubGlobal('navigator', {
      serial: {
        requestPort,
        getPorts: async () => [port],
      },
    })
    vi.stubGlobal('localStorage', {
      setItem() {},
      getItem: () => JSON.stringify({ transport: 'spp', name: 'Printer Bluetooth (SPP)', portIndex: 0 }),
    })
    const p = new BluetoothPrinter()
    p.configure({ transport: 'spp' })
    expect(await p.restore()).toBe('Printer Bluetooth (SPP)')
    await p.print(lines)
    expect(requestPort).not.toHaveBeenCalled()
    expect(new Uint8Array(writes.flatMap((w) => Array.from(w)))).toEqual(encodeEscPos(lines))
  })

  it('menandai pembatalan dialog pemilih printer sebagai PICKER_CANCELLED', async () => {
    vi.stubGlobal('navigator', {
      serial: {
        requestPort: async () => {
          const err = new Error("Failed to execute 'requestPort' on 'Serial': No port selected by the user.")
          err.name = 'NotFoundError'
          throw err
        },
        getPorts: async () => [],
      },
    })
    const p = new BluetoothPrinter()
    let caught: unknown
    try {
      await p.connect()
    } catch (e) {
      caught = e
    }
    expect(isAppError(caught) && caught.code === 'PICKER_CANCELLED').toBe(true)
  })

  it('menyambung ulang SPP otomatis bila percobaan buka port pertama gagal (mis. printer baru bangun dari sleep)', async () => {
    const { port, writes, isOpened, getOpenAttempts } = fakeSerialPort({ failOpens: 1 })
    vi.stubGlobal('navigator', {
      serial: {
        requestPort: async () => port,
        getPorts: async () => [port],
      },
    })
    vi.stubGlobal('localStorage', { setItem() {}, getItem: () => null })
    const p = new BluetoothPrinter()
    p.configure({ transport: 'spp' })
    await p.connect()
    await p.print(lines)
    expect(getOpenAttempts()).toBe(2)
    expect(new Uint8Array(writes.flatMap((w) => Array.from(w)))).toEqual(encodeEscPos(lines))
    expect(isOpened()).toBe(false)
  })

  it('mengulang cetak SPP otomatis sekali bila pengiriman putus di tengah jalan', async () => {
    const { port, writes, isOpened } = fakeSerialPort({ failFirstWrite: true })
    vi.stubGlobal('navigator', {
      serial: {
        requestPort: async () => port,
        getPorts: async () => [port],
      },
    })
    vi.stubGlobal('localStorage', { setItem() {}, getItem: () => null })
    const p = new BluetoothPrinter()
    p.configure({ transport: 'spp' })
    await p.connect()
    await p.print(lines)
    expect(new Uint8Array(writes.flatMap((w) => Array.from(w)))).toEqual(encodeEscPos(lines))
    expect(isOpened()).toBe(false)
  })
})
