export type PrinterKind = 'bluetooth' | 'browser' | 'windows'

/**
 * spp: Bluetooth Klasik (Serial Port Profile 00001101) atau USB Serial (OTG) lewat Web Serial.
 *   Cocok untuk printer thermal yang di-pair di Pengaturan Bluetooth Android/laptop (RPP02N, MTP-II, Eppos, dsb).
 * ble: Bluetooth Low Energy (GATT) lewat Web Bluetooth.
 */
export type BluetoothTransport = 'spp' | 'ble'

export interface ReceiptPrinter {
  readonly kind: PrinterKind
  isAvailable(): boolean
  connect(): Promise<string>
  isConnected(): boolean
  deviceName(): string | null
  /** Menyambung ulang tanpa dialog ke printer yang pernah dipilih (bila didukung). */
  restore?(): Promise<string | null>
  /** Mencetak baris teks yang sudah diformat 32 karakter. */
  print(lines: ReceiptLine[]): Promise<void>
}

export interface ThermalBluetoothPrinter extends ReceiptPrinter {
  readonly kind: 'bluetooth'
  configure(opts: { transport: BluetoothTransport }): void
  supportedTransports(): { spp: boolean; ble: boolean }
  restore(): Promise<string | null>
}

export type ReceiptLine =
  | { kind: 'text'; text: string; align?: 'left' | 'center' | 'right'; bold?: boolean; big?: boolean; tall?: boolean }
  | { kind: 'pair'; left: string; right: string; bold?: boolean; tall?: boolean }
  | { kind: 'divider' }
  | { kind: 'feed'; lines: number }

/**
 * driver: digambar lewat driver Windows (cocok untuk driver resmi printer).
 * escpos: perintah ESC/POS mentah dikirim apa adanya (cocok untuk printer Bluetooth
 * atau USB yang dipasang dengan driver "Generic / Text Only" atau port COM).
 */
export type SystemPrintMode = 'driver' | 'escpos'

/** Printer yang terpasang di Windows, dilaporkan oleh Laris Print Bridge. */
export interface SystemPrinter {
  name: string
  isDefault: boolean
}

/** Cetak langsung (tanpa dialog) ke printer Windows lewat bridge lokal di komputer kasir. */
export interface SystemPrinterBridge extends ReceiptPrinter {
  readonly kind: 'windows'
  configure(opts: { url: string; printerName: string | null; mode: SystemPrintMode }): void
  listPrinters(): Promise<SystemPrinter[]>
}
