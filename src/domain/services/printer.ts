export type PrinterKind = 'bluetooth' | 'browser'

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
