import type { ReceiptLine, ReceiptPrinter } from '@/domain/services/printer'

/**
 * Cadangan: cetak lewat dialog print browser. Pratinjau struk di layar
 * diberi kelas .print-area sehingga hanya struk yang tercetak (lihat index.css).
 */
export class BrowserPrinter implements ReceiptPrinter {
  readonly kind = 'browser' as const
  isAvailable() {
    return typeof window !== 'undefined' && typeof window.print === 'function'
  }
  isConnected() {
    return true
  }
  deviceName() {
    return 'Dialog cetak browser'
  }
  async connect() {
    return 'Dialog cetak browser'
  }
  async print(_lines: ReceiptLine[]) {
    void _lines
    window.print()
  }
}
