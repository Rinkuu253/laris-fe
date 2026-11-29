import type { ReceiptLine, ReceiptPrinter } from '@/domain/services/printer'
import { AppError } from '@/core/lib/result'
import { encodeEscPos } from './escpos'

/** Layanan GATT umum printer thermal murah (RPP02N, MTP-II, dsb). */
const SERVICES = [0x18f0, 0xff00, 0xffe0, 'e7810a71-73ae-499d-8c15-faa9aef0c3f2', '49535343-fe7d-4ae5-8fa9-9fafd205e455']
const CHUNK = 180

export class BluetoothPrinter implements ReceiptPrinter {
  readonly kind = 'bluetooth' as const
  private device: BluetoothDevice | null = null
  private ch: BluetoothRemoteGATTCharacteristic | null = null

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
    this.device = await navigator.bluetooth.requestDevice({ acceptAllDevices: true, optionalServices: SERVICES })
    await this.attach()
    return this.device.name ?? 'Printer'
  }

  private async attach() {
    const server = await this.device!.gatt!.connect()
    for (const svc of await server.getPrimaryServices()) {
      for (const c of await svc.getCharacteristics()) {
        if (c.properties.write || c.properties.writeWithoutResponse) {
          this.ch = c
          return
        }
      }
    }
    throw new AppError('NO_CHARACTERISTIC', 'Printer tersambung, tetapi tidak menerima data cetak.')
  }

  async print(lines: ReceiptLine[]) {
    if (!this.device) throw new AppError('PRINTER_NOT_CONNECTED', 'Printer belum tersambung.')
    if (!this.isConnected()) await this.attach()
    const data = encodeEscPos(lines)
    for (let i = 0; i < data.length; i += CHUNK) {
      const part = data.slice(i, i + CHUNK)
      if (this.ch!.properties.writeWithoutResponse) await this.ch!.writeValueWithoutResponse(part)
      else await this.ch!.writeValue(part)
    }
  }
}
