import type { ReceiptLine } from '../services/printer'
import { COLS_58, wrapText } from './layout'

type TextStyle = { bold?: boolean; big?: boolean; tall?: boolean }

/**
 * Penyusun dokumen cetak 58mm. Hasilnya `ReceiptLine[]` yang bisa langsung
 * dikirim ke `usePrinterStore().print()` atau ditampilkan di `ReceiptPreview`.
 *
 * Pakai builder ini untuk SEMUA kertas yang dicetak (struk, rekap kas,
 * laporan singkat) agar aturan lebar, judul, dan baris TOTAL selalu sama.
 *
 * @example
 * const r = new ReceiptBuilder()
 * r.title(outlet.name).center('REKAP KAS SHIFT', { bold: true }).divider()
 * r.pair('Tunai', 'Rp150.000').total('TOTAL', 'Rp150.000').feed()
 * await printer.print(r.build())
 */
export class ReceiptBuilder {
  private readonly out: ReceiptLine[] = []
  constructor(readonly width: number = COLS_58) {}

  /**
   * Judul (biasanya nama outlet): huruf besar, tebal, rata tengah.
   * Muat 16 huruf memakai font big; lebih panjang memakai font tall
   * (tetap 32 kolom) supaya tidak terpotong.
   */
  title(text: string): this {
    const t = text.trim().toUpperCase()
    return t.length <= Math.floor(this.width / 2)
      ? this.center(t, { bold: true, big: true })
      : this.center(t, { bold: true, tall: true })
  }

  /** Teks rata tengah, dibungkus per kata sesuai lebar (16 kolom bila big). */
  center(text: string, style: TextStyle = {}): this {
    const max = style.big ? Math.floor(this.width / 2) : this.width
    for (const t of wrapText(text, max)) this.out.push({ kind: 'text', text: t, align: 'center', ...style })
    return this
  }

  /** Teks rata kiri, dibungkus per kata. */
  text(text: string, style: Omit<TextStyle, 'big'> = {}): this {
    for (const t of wrapText(text, this.width)) this.out.push({ kind: 'text', text: t, ...style })
    return this
  }

  /**
   * Teks dengan awalan (mis. "2x " atau "   + "); baris lanjutannya menjorok
   * sejajar dengan teks. Memakai `pair` karena baris `text` membuang spasi di depan.
   */
  hanging(prefix: string, text: string, style: { bold?: boolean; tall?: boolean } = {}): this {
    // Kolom terakhir selalu spasi, lihat pairLine.
    wrapText(text, this.width - 1 - prefix.length).forEach((t, i) => {
      this.out.push({ kind: 'pair', left: (i ? ' '.repeat(prefix.length) : prefix) + t, right: '', ...style })
    })
    return this
  }

  /**
   * Label kiri dan nilai kanan dalam satu baris; label dipotong bila terlalu panjang.
   * Bila nilai kanan sendiri tidak muat, label dan nilai dicetak di baris terpisah.
   */
  pair(left: string, right: string, style: { bold?: boolean; tall?: boolean } = {}): this {
    if (right.length > this.width - 2) {
      this.text(left, style)
      for (const t of wrapText(right, this.width)) this.out.push({ kind: 'text', text: t, align: 'right', ...style })
      return this
    }
    this.out.push({ kind: 'pair', left, right, ...style })
    return this
  }

  /** Baris total yang ditonjolkan: tebal dan 2x tinggi, diapit garis putus-putus. */
  total(label: string, value: string): this {
    return this.divider().pair(label, value, { bold: true, tall: true }).divider()
  }

  divider(): this {
    this.out.push({ kind: 'divider' })
    return this
  }

  /** Dorong kertas agar bagian akhir melewati pisau potong (bawaan 4 baris). */
  feed(lines = 4): this {
    this.out.push({ kind: 'feed', lines })
    return this
  }

  /** Sisipkan baris yang sudah jadi (misalnya dari builder lain). */
  push(...lines: ReceiptLine[]): this {
    this.out.push(...lines)
    return this
  }

  build(): ReceiptLine[] {
    return [...this.out]
  }
}
