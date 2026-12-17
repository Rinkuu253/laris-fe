import type { ReceiptLine } from '@/domain/services/printer'
import { PAPER_58, pairLine, wrapText } from '@/domain/receipt'

/** Encoder ESC/POS minimal untuk printer thermal 58mm (32 kolom, font A). */
const ESC = 0x1b
const GS = 0x1d

const ascii = (s: string): number[] =>
  Array.from(s.normalize('NFKD').replace(/[\u0300-\u036f]/g, ''), (ch) => {
    const c = ch.charCodeAt(0)
    if (ch === '·') return 0x2d
    if (ch === '−') return 0x2d
    return c < 0x80 ? c : 0x3f
  })

export function encodeEscPos(lines: ReceiptLine[], cols = PAPER_58.cols): Uint8Array {
  const out: number[] = [ESC, 0x40] // init
  const align = (a: 'left' | 'center' | 'right') => out.push(ESC, 0x61, a === 'left' ? 0 : a === 'center' ? 1 : 2)
  const bold = (on: boolean) => out.push(ESC, 0x45, on ? 1 : 0)
  // 0x11 = 2x lebar & 2x tinggi (16 kolom); 0x01 = 1x lebar & 2x tinggi (tetap 32 kolom); 0x00 = normal
  const charSize = (mode: 'normal' | 'tall' | 'big') =>
    out.push(GS, 0x21, mode === 'big' ? 0x11 : mode === 'tall' ? 0x01 : 0x00)
  const text = (s: string) => out.push(...ascii(s), 0x0a)

  for (const l of lines) {
    switch (l.kind) {
      case 'text': {
        align(l.align ?? 'left')
        bold(!!l.bold)
        const mode = l.big ? 'big' : l.tall ? 'tall' : 'normal'
        charSize(mode)
        const maxCols = l.big ? Math.floor(cols / 2) : cols
        for (const chunk of wrapText(l.text, maxCols)) {
          text(chunk)
        }
        charSize('normal')
        bold(false)
        break
      }
      case 'pair':
        align('left')
        bold(!!l.bold)
        charSize(l.tall ? 'tall' : 'normal')
        text(pairLine(l.left, l.right, cols))
        charSize('normal')
        bold(false)
        break
      case 'divider':
        align('left')
        text('-'.repeat(cols))
        break
      case 'feed':
        out.push(ESC, 0x64, l.lines)
        break
    }
  }
  out.push(GS, 0x56, 0x42, 0x00) // potong kertas bila didukung
  return new Uint8Array(out)
}
