import type { ReceiptLine, ReceiptPrinter } from '@/domain/services/printer'
import { AppError } from '@/core/lib/result'
import { encodeEscPos } from './escpos'

/**
 * Pasangan layanan GATT dan karakteristik tulis printer thermal Bluetooth murah
 * (RPP02N, MTP-II, PT-210, Goojprt, Xprinter, dsb). Karakteristik yang dikenal
 * dipilih lebih dulu; yang lain hanya cadangan.
 */
const KNOWN: Array<{ service: BluetoothServiceUUID; char: BluetoothServiceUUID }> = [
  { service: 0x18f0, char: 0x2af1 },
  { service: 'e7810a71-73ae-499d-8c15-faa9aef0c3f2', char: 'bef8d6c9-9c21-4c9e-b632-bd58c1009f9f' },
  { service: '49535343-fe7d-4ae5-8fa9-9fafd205e455', char: '49535343-8841-43f4-a8d4-ecbe34729bb3' },
  { service: 0xff00, char: 0xff02 },
  { service: 0xffe0, char: 0xffe1 },
  { service: 0xfee7, char: 0xfec7 },
]
const SERVICES = [...KNOWN.map((k) => k.service), 0xae30, 0x1101]

/**
 * BLE tanpa negosiasi MTU hanya memuat 20 byte per tulis. Potongan lebih besar
 * membuat banyak printer murah diam saja atau mencetak setengah struk.
 */
const CHUNK = 20
/** Jeda antar potongan supaya buffer printer tidak luber (tulis tanpa respons). */
const GAP_MS = 12
const STORE_KEY = 'laris.printer.bt'

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const withTimeout = <T,>(p: Promise<T>, ms: number, msg: string) =>
  Promise.race([p, new Promise<never>((_, rej) => setTimeout(() => rej(new AppError('BT_TIMEOUT', msg)), ms))])

export class BluetoothPrinter implements ReceiptPrinter {
  readonly kind = 'bluetooth' as const
  private device: BluetoothDevice | null = null
  private ch: BluetoothRemoteGATTCharacteristic | null = null
  /** Antrean: dua struk tidak boleh tercampur di tengah pengiriman. */
  private queue: Promise<unknown> = Promise.resolve()

  isAvailable() {
    return typeof navigator !== 'undefined' && !!navigator.bluetooth
  }
  isConnected() {
    return !!this.device?.gatt?.connected && !!this.ch
  }
  deviceName() {
    return this.device?.name ?? null
  }

  async connect(): Promise<string> {
    if (!navigator.bluetooth) throw new AppError('NO_BLUETOOTH', 'Browser ini tidak mendukung Bluetooth. Pakai Chrome di Android atau laptop.')
    const device = await navigator.bluetooth.requestDevice({ acceptAllDevices: true, optionalServices: SERVICES })
    this.use(device)
    await this.attach()
    return device.name ?? 'Printer'
  }

  /**
   * Menyambung ulang ke printer yang pernah dipilih tanpa dialog (setelah aplikasi
   * dibuka ulang). Butuh navigator.bluetooth.getDevices; bila tidak ada, kembali null.
   */
  async restore(): Promise<string | null> {
    if (this.isConnected()) return this.deviceName()
    const saved = readSaved()
    if (!saved || !navigator.bluetooth?.getDevices) return null
    const devices = await navigator.bluetooth.getDevices().catch(() => [])
    const device = devices.find((d) => d.id === saved.id) ?? devices.find((d) => !!saved.name && d.name === saved.name)
    if (!device) return null
    this.use(device)
    try {
      await this.attach()
      return device.name ?? saved.name ?? 'Printer'
    } catch {
      return null
    }
  }

  private use(device: BluetoothDevice) {
    if (this.device !== device) {
      device.addEventListener('gattserverdisconnected', () => {
        this.ch = null
      })
    }
    this.device = device
    this.ch = null
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify({ id: device.id, name: device.name ?? null }))
    } catch {
      // localStorage bisa ditolak (mode privat); printer tetap bisa dipakai sesi ini.
    }
  }

  private async attach() {
    const gatt = this.device?.gatt
    if (!gatt) throw new AppError('PRINTER_NOT_CONNECTED', 'Printer belum tersambung.')
    const server = await withTimeout(gatt.connect(), 10000, 'Printer Bluetooth tidak menjawab. Nyalakan printer dan dekatkan ke perangkat.')
    for (const k of KNOWN) {
      try {
        const c = await (await server.getPrimaryService(k.service)).getCharacteristic(k.char)
        if (c.properties.write || c.properties.writeWithoutResponse) {
          this.ch = c
          return
        }
      } catch {
        // Layanan ini tidak ada di printer tersebut; coba berikutnya.
      }
    }
    for (const svc of await server.getPrimaryServices()) {
      for (const c of await svc.getCharacteristics().catch(() => [])) {
        if (c.properties.write || c.properties.writeWithoutResponse) {
          this.ch = c
          return
        }
      }
    }
    throw new AppError('NO_CHARACTERISTIC', 'Printer tersambung, tetapi tidak menerima data cetak.')
  }

  /** Sambung ulang otomatis (maks 2 kali) bila koneksi putus, mis. printer sempat tidur. */
  private async ensure() {
    if (!this.device) {
      if (!(await this.restore())) throw new AppError('PRINTER_NOT_CONNECTED', 'Printer belum tersambung. Buka pengaturan Struk dan printer, lalu Cari printer.')
    }
    for (let i = 0; !this.isConnected(); i++) {
      try {
        await this.attach()
      } catch (e) {
        if (i >= 1) throw e
        await sleep(600)
      }
    }
  }

  private async send(data: Uint8Array) {
    const ch = this.ch!
    const noResponse = ch.properties.writeWithoutResponse
    for (let i = 0; i < data.length; i += CHUNK) {
      const part = data.slice(i, i + CHUNK)
      if (noResponse) {
        await ch.writeValueWithoutResponse(part)
        await sleep(GAP_MS)
      } else if (ch.writeValueWithResponse) await ch.writeValueWithResponse(part)
      else await ch.writeValue(part)
    }
  }

  print(lines: ReceiptLine[]) {
    const job = this.queue.then(async () => {
      await this.ensure()
      const data = encodeEscPos(lines)
      try {
        await this.send(data)
      } catch {
        // Koneksi putus di tengah jalan: sambung ulang dan kirim ulang sekali.
        this.ch = null
        await this.ensure()
        await this.send(data)
      }
    })
    this.queue = job.catch(() => {})
    return job
  }
}

function readSaved(): { id: string; name: string | null } | null {
  try {
    const raw = localStorage.getItem(STORE_KEY)
    return raw ? (JSON.parse(raw) as { id: string; name: string | null }) : null
  } catch {
    return null
  }
}
