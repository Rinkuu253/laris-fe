/**
 * Aturan tata letak struk thermal 58mm Laris.
 *
 * Kertas 58mm dengan font A ESC/POS memuat 32 karakter per baris. Huruf
 * "big" (2x lebar + 2x tinggi) hanya memuat 16 karakter; huruf "tall"
 * (2x tinggi saja) tetap 32 karakter. Semua jalur cetak (Bluetooth,
 * printer Windows, dialog browser) dan pratinjau layar memakai aturan ini,
 * jadi ubah di sini, bukan di halaman.
 */
export const PAPER_58 = {
  /** Lebar kertas, dikirim ke Laris Print Bridge. */
  paperWidth: '58mm',
  /** Kolom per baris pada font normal atau tall. */
  cols: 32,
  /** Kolom per baris pada font big (2x lebar). */
  bigCols: 16,
  /** Lebar pratinjau di layar (px) yang meniru 32 kolom. */
  previewWidthPx: 260,
} as const

/** Satu baris struk 58mm muat 32 karakter (80mm: 48). */
export const COLS_58 = PAPER_58.cols

/** Potong teks panjang ke beberapa baris tanpa memotong kata bila bisa. */
export function wrapText(text: string, width: number): string[] {
  const out: string[] = []
  for (const para of text.split('\n')) {
    let line = ''
    for (const word of para.split(/\s+/).filter(Boolean)) {
      if (word.length > width) {
        if (line) out.push(line)
        for (let i = 0; i < word.length; i += width) out.push(word.slice(i, i + width))
        line = out.pop() ?? ''
        if (line.length === width) {
          out.push(line)
          line = ''
        }
        continue
      }
      const next = line ? `${line} ${word}` : word
      if (next.length > width) {
        out.push(line)
        line = word
      } else line = next
    }
    out.push(line)
  }
  return out
}

/** Kiri dan kanan dalam satu baris selebar `width`; kiri dipotong bila tidak muat. */
export function pairLine(left: string, right: string, width: number): string {
  const space = width - right.length - 1
  const l = left.length > space ? left.slice(0, Math.max(0, space)) : left
  return l + ' '.repeat(Math.max(1, width - l.length - right.length)) + right
}
