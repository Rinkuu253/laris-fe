export type PrinterKind = 'bluetooth' | 'browser' | 'windows'

export interface ReceiptPrinter {
  readonly kind: PrinterKind
  isAvailable(): boolean
  connect(): Promise<string>
  isConnected(): boolean
  deviceName(): string | null
  /** Mencetak baris teks yang sudah diformat 32 karakter. */
  print(lines: ReceiptLine[]): Promise<void>
}

export type ReceiptLine =
  | { kind: 'text'; text: string; align?: 'left' | 'center' | 'right'; bold?: boolean; big?: boolean }
  | { kind: 'pair'; left: string; right: string; bold?: boolean }
  | { kind: 'divider' }
  | { kind: 'feed'; lines: number }

/** Printer yang terpasang di Windows, dilaporkan oleh Laris Print Bridge. */
export interface SystemPrinter {
  name: string
  isDefault: boolean
}

/** Cetak langsung (tanpa dialog) ke printer Windows lewat bridge lokal di komputer kasir. */
export interface SystemPrinterBridge extends ReceiptPrinter {
  readonly kind: 'windows'
  configure(opts: { url: string; printerName: string | null }): void
  listPrinters(): Promise<SystemPrinter[]>
}
