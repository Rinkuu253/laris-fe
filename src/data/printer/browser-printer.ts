import type { ReceiptLine, ReceiptPrinter } from '@/domain/services/printer'
import { COLS_58, pairLine } from '@/domain/usecases/build-receipt'

const SHEET_ID = 'laris-print-sheet'

/**
 * Cadangan: cetak lewat dialog print sistem/browser. Menyusun elemen cetak khusus
 * (#laris-print-sheet) langsung dari baris struk agar di tablet/Android tidak
 * memunculkan halaman kosong akibat tinggi layout utama (#root).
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
  async print(lines: ReceiptLine[]) {
    if (typeof document !== 'undefined') renderPrintSheet(lines)
    window.print()
  }
}

function renderPrintSheet(lines: ReceiptLine[]) {
  let sheet = document.getElementById(SHEET_ID)
  if (!sheet) {
    sheet = document.createElement('div')
    sheet.id = SHEET_ID
    sheet.className = 'print-sheet'
    sheet.setAttribute('aria-hidden', 'true')
    document.body.appendChild(sheet)
  }
  sheet.replaceChildren()
  for (const l of lines) {
    if (l.kind === 'divider') {
      const hr = document.createElement('div')
      hr.style.borderTop = '1px dashed #111'
      hr.style.margin = '6px 0'
      sheet.appendChild(hr)
      continue
    }
    if (l.kind === 'feed') continue
    const pre = document.createElement('pre')
    pre.style.margin = '0'
    pre.style.fontFamily = 'inherit'
    if (l.kind === 'pair') {
      pre.style.whiteSpace = 'pre'
      if (l.bold) pre.style.fontWeight = '800'
      pre.textContent = pairLine(l.left, l.right, COLS_58)
    } else {
      pre.style.whiteSpace = 'pre-wrap'
      if (l.align === 'center') pre.style.textAlign = 'center'
      else if (l.align === 'right') pre.style.textAlign = 'right'
      if (l.bold) pre.style.fontWeight = '700'
      if (l.big) pre.style.fontSize = '14px'
      pre.textContent = l.text || ' '
    }
    sheet.appendChild(pre)
  }
}
