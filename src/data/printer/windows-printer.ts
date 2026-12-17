import type { ReceiptLine, SystemPrintMode, SystemPrinter, SystemPrinterBridge } from '@/domain/services/printer'
import { AppError } from '@/core/lib/result'
import { encodeEscPos } from './escpos'
import { PAPER_58 } from '@/domain/receipt'

const DEFAULT_BRIDGE_URL = 'http://127.0.0.1:9123'

const NOT_RUNNING =
  'Laris Print Bridge tidak merespons. Pastikan jendela "Laris Print Bridge" di komputer kasir sedang terbuka, lalu coba lagi.'

/**
 * Cetak tanpa dialog ke printer Windows (USB thermal) lewat Laris Print Bridge,
 * server kecil di komputer kasir (lihat folder print-bridge). Bridge mencetak
 * lewat driver Windows, jadi semua printer yang tes cetak Windows-nya jalan ikut bisa.
 */
export class WindowsPrinter implements SystemPrinterBridge {
  readonly kind = 'windows' as const
  private url = DEFAULT_BRIDGE_URL
  private printerName: string | null = null
  private mode: SystemPrintMode = 'driver'

  configure({ url, printerName, mode }: { url: string; printerName: string | null; mode: SystemPrintMode }) {
    this.url = (url.trim() || DEFAULT_BRIDGE_URL).replace(/\/+$/, '')
    this.printerName = printerName
    this.mode = mode
  }
  isAvailable() {
    return typeof fetch === 'function'
  }
  isConnected() {
    return !!this.printerName
  }
  deviceName() {
    return this.printerName
  }

  private async request<T>(path: string, init?: RequestInit, timeoutMs = 8000): Promise<T> {
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), timeoutMs)
    let res: Response
    try {
      res = await fetch(this.url + path, { ...init, signal: ctrl.signal })
    } catch {
      throw new AppError('BRIDGE_UNREACHABLE', NOT_RUNNING)
    } finally {
      clearTimeout(timer)
    }
    const data = (await res.json().catch(() => ({}))) as T & { error?: string }
    if (!res.ok) throw new AppError('BRIDGE_ERROR', data.error || 'Printer Windows menolak pekerjaan cetak.', { status: res.status })
    return data
  }

  async listPrinters(): Promise<SystemPrinter[]> {
    const data = await this.request<{ printers?: SystemPrinter[] }>('/printers')
    return Array.isArray(data.printers) ? data.printers : []
  }

  /** Mengembalikan printer terpilih; bila belum ada, pakai printer default Windows. */
  async connect(): Promise<string> {
    const list = await this.listPrinters()
    if (!list.length) throw new AppError('NO_PRINTER', 'Tidak ada printer terpasang di Windows. Pasang driver printer thermal dulu.')
    const chosen = list.find((p) => p.name === this.printerName) ?? list.find((p) => p.isDefault) ?? list[0]
    this.printerName = chosen.name
    return chosen.name
  }

  async print(lines: ReceiptLine[]) {
    if (!this.printerName) throw new AppError('PRINTER_NOT_CONNECTED', 'Printer Windows belum dipilih. Buka pengaturan Struk dan printer.')
    await this.request('/print', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        printerName: this.printerName,
        mode: this.mode,
        lines,
        // Mode ESC/POS: byte yang sama persis dengan jalur Bluetooth.
        data: this.mode === 'escpos' ? toBase64(encodeEscPos(lines)) : undefined,
        paperWidth: PAPER_58.paperWidth,
        title: 'Struk Laris',
      }),
    }, 25000)
  }
}

function toBase64(bytes: Uint8Array): string {
  let bin = ''
  for (const b of bytes) bin += String.fromCharCode(b)
  return btoa(bin)
}
