import type { ReceiptLine } from '@/domain/services/printer'
import { pairLine } from '@/domain/usecases/build-receipt'

/** Encoder ESC/POS minimal untuk printer thermal 58mm (32 kolom, font A). */
const ESC = 0x1b
const GS = 0x1d

const ascii = (s: string): number[] =>
  Array.from(s.normalize('NFKD').replace(/[̀-ͯ]/g, ''), (ch) => {
    const c = ch.charCodeAt(0)
    if (ch === '·') return 0x2d
    if (ch === '−') return 0x2d
    return c < 0x80 ? c : 0x3f
  })

export function encodeEscPos(lines: ReceiptLine[], cols = 32): Uint8Array {
  const out: number[] = [ESC, 0x40] // init
  const align = (a: 'left' | 'center' | 'right') => out.push(ESC, 0x61, a === 'left' ? 0 : a === 'center' ? 1 : 2)
  const bold = (on: boolean) => out.push(ESC, 0x45, on ? 1 : 0)
  const size = (big: boolean) => out.push(GS, 0x21, big ? 0x11 : 0x00)
  const text = (s: string) => out.push(...ascii(s), 0x0a)

  for (const l of lines) {
    switch (l.kind) {
      case 'text':
        align(l.align ?? 'left')
        bold(!!l.bold)
        size(!!l.big)
        text(l.big ? l.text.slice(0, cols / 2) : l.text)
        size(false)
        bold(false)
        break
      case 'pair':
        align('left')
        bold(!!l.bold)
        text(pairLine(l.left, l.right, cols))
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
