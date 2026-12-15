import type { BluetoothTransport, ReceiptLine, ThermalBluetoothPrinter } from '@/domain/services/printer'
import { AppError, isAppError } from '@/core/lib/result'
import { encodeEscPos } from './escpos'

/** UUID standar Serial Port Profile (SPP / RFCOMM) untuk printer thermal Bluetooth Klasik. */
const SPP_UUID = '00001101-0000-1000-8000-00805f9b34fb'

/**
 * Pasangan layanan GATT dan karakteristik tulis printer thermal Bluetooth LE
 * (RPP02N BLE, MTP-II, PT-210, Goojprt, Xprinter, dsb). Karakteristik yang dikenal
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
const BLE_CHUNK = 20
const BLE_GAP_MS = 12

/** Potongan tulis RFCOMM / USB Serial supaya buffer UART printer murah tidak meluber. */
const SPP_CHUNK = 256
const SPP_GAP_MS = 15
const SPP_FLUSH_MS = 350
/** Jeda minimum setelah menutup soket RFCOMM sebelum membuka ulang agar Bluetooth Android sempat melepas kanal lama. */
const SPP_REOPEN_COOLDOWN_MS = 900
const SPP_OPEN_TIMEOUT_MS = 8000
const SPP_CLOSE_TIMEOUT_MS = 2500
const SPP_RETRY_DELAY_MS = 1200
const SPP_MAX_OPEN_ATTEMPTS = 3

const STORE_KEY = 'laris.printer.bt'

type SavedBt =
  | {
      transport: 'spp'
      name: string
      portIndex?: number
      usbVendorId?: number
      usbProductId?: number
      bluetoothServiceClassId?: string
    }
  | {
      transport?: 'ble'
      id: string
      name: string | null
    }

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const withTimeout = <T,>(p: Promise<T>, ms: number, msg: string) =>
  Promise.race([p, new Promise<never>((_, rej) => setTimeout(() => rej(new AppError('BT_TIMEOUT', msg)), ms))])

/** Deteksi pembatalan dialog pemilih printer oleh pengguna agar tidak dianggap galat sistem. */
export function isPickerCancelled(e: unknown): boolean {
  if (!e || typeof e !== 'object') return false
  const name = (e as { name?: string }).name
  const msg = String((e as { message?: string }).message ?? '')
  return (
    name === 'AbortError' ||
    (name === 'NotFoundError' && /cancel|no port selected|no device selected/i.test(msg)) ||
    /user cancelled/i.test(msg)
  )
}

export class BluetoothPrinter implements ThermalBluetoothPrinter {
  readonly kind = 'bluetooth' as const
  private transport: BluetoothTransport = 'spp'
  private port: SerialPort | null = null
  private portLabel: string | null = null
  private lastSppCloseAt = 0
  private device: BluetoothDevice | null = null
  private ch: BluetoothRemoteGATTCharacteristic | null = null
  /** Antrean: dua struk tidak boleh tercampur di tengah pengiriman. */
  private queue: Promise<unknown> = Promise.resolve()

  configure({ transport }: { transport: BluetoothTransport }) {
    this.transport = transport
  }

  supportedTransports() {
    return {
      spp: typeof navigator !== 'undefined' && !!navigator.serial,
      ble: typeof navigator !== 'undefined' && !!navigator.bluetooth,
    }
  }

  private effectiveTransport(): BluetoothTransport {
    const sup = this.supportedTransports()
    if (this.transport === 'spp' && !sup.spp && sup.ble) return 'ble'
    if (this.transport === 'ble' && !sup.ble && sup.spp) return 'spp'
    return this.transport
  }

  isAvailable() {
    const sup = this.supportedTransports()
    return sup.spp || sup.ble
  }

  isConnected() {
    if (this.effectiveTransport() === 'spp') return !!this.port
    return !!this.device?.gatt?.connected && !!this.ch
  }

  deviceName() {
    if (this.effectiveTransport() === 'spp') return this.portLabel
    return this.device?.name ?? null
  }

  async connect(): Promise<string> {
    if (!this.isAvailable()) {
      throw new AppError('NO_BLUETOOTH', 'Browser ini tidak mendukung Bluetooth. Pakai Chrome di Android atau laptop.')
    }
    return this.effectiveTransport() === 'spp' ? this.connectSpp() : this.connectBle()
  }

  private async connectSpp(): Promise<string> {
    if (!navigator.serial) {
      throw new AppError('NO_BLUETOOTH', 'Browser ini tidak mendukung Bluetooth Serial. Pakai Chrome di Android atau laptop.')
    }
    let port: SerialPort
    try {
      port = await navigator.serial.requestPort({
        allowedBluetoothServiceClassIds: [SPP_UUID],
      })
    } catch (e) {
      if (isPickerCancelled(e)) throw new AppError('PICKER_CANCELLED', 'Pemilihan printer dibatalkan.')
      throw e
    }
    const prev = this.port
    this.port = port
    if (prev && prev !== port) {
      await prev.close().catch(() => {})
      await prev.forget?.().catch(() => {})
    }
    const info = port.getInfo?.() ?? {}
    const ports = await navigator.serial.getPorts().catch((): SerialPort[] => [])
    const idx = ports.indexOf(port)
    const label = info.usbVendorId ? 'Printer USB Serial' : 'Printer Bluetooth (SPP)'
    this.portLabel = label
    writeSaved({
      transport: 'spp',
      name: label,
      portIndex: idx >= 0 ? idx : undefined,
      usbVendorId: info.usbVendorId,
      usbProductId: info.usbProductId,
      bluetoothServiceClassId: info.bluetoothServiceClassId ? String(info.bluetoothServiceClassId) : SPP_UUID,
    })
    return label
  }

  private async connectBle(): Promise<string> {
    if (!navigator.bluetooth) {
      throw new AppError('NO_BLUETOOTH', 'Browser ini tidak mendukung Bluetooth LE. Pakai Chrome di Android atau laptop.')
    }
    let device: BluetoothDevice
    try {
      device = await navigator.bluetooth.requestDevice({ acceptAllDevices: true, optionalServices: SERVICES })
    } catch (e) {
      if (isPickerCancelled(e)) throw new AppError('PICKER_CANCELLED', 'Pemilihan printer dibatalkan.')
      throw e
    }
    this.useBle(device)
    try {
      await this.attachBle()
    } catch (e) {
      const name = device.name ?? 'Printer'
      if (this.supportedTransports().spp) {
        throw new AppError(
          'BLE_CONNECT_FAILED',
          `Gagal menyambung ke "${name}" lewat Bluetooth LE. Bila printer ini sudah di-pair di Pengaturan Bluetooth (seperti RPP02N, MTP-II, atau Eppos), pilih jenis "Bluetooth Klasik (SPP)" lalu pilih ulang printernya.`,
        )
      }
      throw e
    }
    return device.name ?? 'Printer'
  }

  /**
   * Menyambung ulang ke printer yang pernah dipilih tanpa dialog (setelah aplikasi
   * dibuka ulang). Di mode SPP memakai navigator.serial.getPorts(); di mode BLE memakai
   * navigator.bluetooth.getDevices() bila tersedia.
   */
  async restore(): Promise<string | null> {
    return this.effectiveTransport() === 'spp' ? this.restoreSpp() : this.restoreBle()
  }

  private async restoreSpp(): Promise<string | null> {
    if (this.port && this.portLabel) return this.portLabel
    if (!navigator.serial?.getPorts) return null
    const ports = await navigator.serial.getPorts().catch((): SerialPort[] => [])
    if (!ports.length) return null
    const saved = readSaved()
    const sppSaved = saved?.transport === 'spp' ? saved : null
    let port: SerialPort | undefined
    if (sppSaved?.usbVendorId !== undefined) {
      port = ports.find((p) => {
        const info = p.getInfo?.() ?? {}
        return info.usbVendorId === sppSaved.usbVendorId && info.usbProductId === sppSaved.usbProductId
      })
    }
    if (!port && sppSaved?.portIndex !== undefined && ports[sppSaved.portIndex]) {
      port = ports[sppSaved.portIndex]
    }
    if (!port) port = ports[ports.length - 1]
    this.port = port
    const info = port.getInfo?.() ?? {}
    this.portLabel = sppSaved?.name ?? (info.usbVendorId ? 'Printer USB Serial' : 'Printer Bluetooth (SPP)')
    return this.portLabel
  }

  private async restoreBle(): Promise<string | null> {
    if (this.device?.gatt?.connected && this.ch) return this.device.name ?? 'Printer'
    const saved = readSaved()
    if (!saved || saved.transport === 'spp') return null
    if (!navigator.bluetooth?.getDevices) return null
    const devices = await navigator.bluetooth.getDevices().catch(() => [])
    const device = devices.find((d) => d.id === saved.id) ?? devices.find((d) => !!saved.name && d.name === saved.name)
    if (!device) return null
    this.useBle(device)
    try {
      await this.attachBle()
      return device.name ?? saved.name ?? 'Printer'
    } catch {
      return null
    }
  }

  private useBle(device: BluetoothDevice) {
    if (this.device !== device) {
      device.addEventListener('gattserverdisconnected', () => {
        this.ch = null
      })
    }
    this.device = device
    this.ch = null
    writeSaved({ transport: 'ble', id: device.id, name: device.name ?? null })
  }

  private async attachBle() {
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

  /** Sambung ulang otomatis (maks 2 kali) bila koneksi BLE putus, mis. printer sempat tidur. */
  private async ensureBle() {
    if (!this.device) {
      const restored = await this.restoreBle()
      if (!restored) {
        const saved = readSaved()
        if (saved && saved.transport !== 'spp' && navigator.bluetooth) {
          try {
            const opts = saved.name
              ? { filters: [{ name: saved.name }], optionalServices: SERVICES }
              : { acceptAllDevices: true, optionalServices: SERVICES }
            const device = await navigator.bluetooth.requestDevice(opts)
            this.useBle(device)
          } catch (e) {
            if (isPickerCancelled(e)) throw new AppError('PICKER_CANCELLED', 'Pemilihan printer dibatalkan.')
            throw new AppError('PRINTER_NOT_CONNECTED', 'Printer belum tersambung. Buka pengaturan Struk dan printer, lalu Pilih printer.')
          }
        } else {
          throw new AppError('PRINTER_NOT_CONNECTED', 'Printer belum tersambung. Buka pengaturan Struk dan printer, lalu Pilih printer.')
        }
      }
    }
    for (let i = 0; !(this.device?.gatt?.connected && this.ch); i++) {
      try {
        await this.attachBle()
      } catch (e) {
        if (i >= 1) throw e
        await sleep(600)
      }
    }
  }

  private async sendBle(data: Uint8Array) {
    const ch = this.ch!
    const noResponse = ch.properties.writeWithoutResponse
    for (let i = 0; i < data.length; i += BLE_CHUNK) {
      const part = data.slice(i, i + BLE_CHUNK)
      if (noResponse) {
        await ch.writeValueWithoutResponse(part)
        await sleep(BLE_GAP_MS)
      } else if (ch.writeValueWithResponse) await ch.writeValueWithResponse(part)
      else await ch.writeValue(part)
    }
  }

  private async safeCloseSpp(port: SerialPort) {
    try {
      if (port.readable && !port.readable.locked) {
        await withTimeout(port.readable.cancel(), 1000, 'close-read-timeout').catch(() => {})
      }
    } catch {
      // Abaikan bila stream readable tidak tersedia atau sudah tertutup.
    }
    await withTimeout(port.close(), SPP_CLOSE_TIMEOUT_MS, 'close-timeout').catch(() => {})
    this.lastSppCloseAt = Date.now()
  }

  private async openSppWithRetry(): Promise<SerialPort> {
    if (!this.port) {
      const restored = await this.restoreSpp()
      if (!restored || !this.port) {
        throw new AppError('PRINTER_NOT_CONNECTED', 'Printer Bluetooth belum dipilih. Buka pengaturan Struk dan printer, lalu Pilih printer.')
      }
    }

    let lastErr: unknown = null
    for (let attempt = 0; attempt < SPP_MAX_OPEN_ATTEMPTS; attempt++) {
      // Tunggu jeda cooldown bila soket RFCOMM baru saja ditutup agar tidak ditolak stack Bluetooth Android.
      const sinceClose = Date.now() - this.lastSppCloseAt
      if (this.lastSppCloseAt > 0 && sinceClose < SPP_REOPEN_COOLDOWN_MS) {
        await sleep(SPP_REOPEN_COOLDOWN_MS - sinceClose)
      }

      const port: SerialPort | null = this.port
      if (!port) break

      // Bila port masih terbuka dari sesi sebelumnya tapi writable-nya macet/tidak siap, tutup dulu supaya bersih.
      if (port.writable && attempt > 0) {
        await this.safeCloseSpp(port)
      }

      if (port.writable) return port

      try {
        await withTimeout(
          port.open({ baudRate: 9600 }),
          SPP_OPEN_TIMEOUT_MS,
          'Printer Bluetooth tidak menjawab. Pastikan printer menyala dan dekat dengan perangkat.',
        )
        if (port.writable) return port
      } catch (e) {
        // Jika port ternyata sudah terbuka (InvalidStateError) dan writable siap dipakai, langsung gunakan.
        if (e && typeof e === 'object' && (e as { name?: string }).name === 'InvalidStateError' && port.writable) {
          return port
        }
        lastErr = e
        // Bersihkan soket setengah-terbuka (mis. InvalidStateError / NetworkError saat printer bangun dari sleep).
        await this.safeCloseSpp(port)

        if (attempt < SPP_MAX_OPEN_ATTEMPTS - 1) {
          // Segarkan referensi port dari browser bila Android sempat meng-enumerasi ulang perangkat Bluetooth.
          const prevPort: SerialPort = port
          this.port = null
          await sleep(SPP_RETRY_DELAY_MS)
          const ports: SerialPort[] = (await navigator.serial?.getPorts?.().catch((): SerialPort[] => [])) ?? []
          const alt = ports.find((p) => p !== prevPort)
          if (alt && attempt === 1) {
            this.port = alt
          } else {
            await this.restoreSpp()
            if (!this.port) this.port = prevPort
          }
        }
      }
    }

    if (isAppError(lastErr)) throw lastErr
    throw new AppError(
      'PRINTER_OFFLINE',
      'Printer Bluetooth tidak merespons. Pastikan printer menyala, kertas terpasang, sudah di-pair di Pengaturan Bluetooth perangkat ini, dan tidak sedang tersambung ke perangkat lain.',
    )
  }

  private async writeSppOnce(port: SerialPort, data: Uint8Array) {
    if (!port.writable) {
      throw new AppError('PRINTER_OFFLINE', 'Port printer belum siap menulis data. Coba nyalakan ulang printer.')
    }
    const writer = port.writable.getWriter()
    try {
      for (let i = 0; i < data.length; i += SPP_CHUNK) {
        await writer.write(data.slice(i, i + SPP_CHUNK))
        if (i + SPP_CHUNK < data.length) await sleep(SPP_GAP_MS)
      }
      await sleep(SPP_FLUSH_MS)
    } finally {
      writer.releaseLock()
    }
  }

  private async sendSpp(data: Uint8Array) {
    for (let attempt = 0; attempt < 2; attempt++) {
      const port = await this.openSppWithRetry()
      try {
        await this.writeSppOnce(port, data)
        return
      } catch (e) {
        if (attempt >= 1) {
          if (isAppError(e)) throw e
          throw new AppError(
            'PRINTER_OFFLINE',
            'Koneksi ke printer Bluetooth terputus saat mencetak. Pastikan printer menyala dan dekat dengan perangkat.',
          )
        }
        await sleep(SPP_RETRY_DELAY_MS)
      } finally {
        await this.safeCloseSpp(port)
      }
    }
  }

  print(lines: ReceiptLine[]) {
    const job = this.queue.then(async () => {
      const data = encodeEscPos(lines)
      if (this.effectiveTransport() === 'spp') {
        await this.sendSpp(data)
        return
      }
      await this.ensureBle()
      try {
        await this.sendBle(data)
      } catch {
        // Koneksi BLE putus di tengah jalan: sambung ulang dan kirim ulang sekali.
        this.ch = null
        await this.ensureBle()
        await this.sendBle(data)
      }
    })
    this.queue = job.catch(() => {})
    return job
  }
}

function writeSaved(value: SavedBt) {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(value))
  } catch {
    // localStorage bisa ditolak (mode privat); printer tetap bisa dipakai sesi ini.
  }
}

function readSaved(): SavedBt | null {
  try {
    const raw = localStorage.getItem(STORE_KEY)
    return raw ? (JSON.parse(raw) as SavedBt) : null
  } catch {
    return null
  }
}
