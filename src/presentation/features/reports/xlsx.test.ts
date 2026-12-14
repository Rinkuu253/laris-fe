import { describe, expect, it } from 'vitest'
import { buildXlsxBytes } from './xlsx'

describe('buildXlsxBytes', () => {
  it('menghasilkan arsip ZIP OOXML valid berisi workbook, styles, dan sheet1 dengan sel angka & teks', () => {
    const bytes = buildXlsxBytes(
      'Penjualan Per Kategori',
      ['Kategori', 'Terjual', 'Penjualan'],
      [
        ['Kopi & Teh', 25, 472000],
        ['Transaksi Manual', 7, 36000],
      ],
    )
    // Header ZIP standar: PK\x03\x04
    expect(bytes[0]).toBe(0x50)
    expect(bytes[1]).toBe(0x4b)
    expect(bytes[2]).toBe(0x03)
    expect(bytes[3]).toBe(0x04)

    const text = new TextDecoder().decode(bytes)
    expect(text).toContain('[Content_Types].xml')
    expect(text).toContain('xl/workbook.xml')
    expect(text).toContain('xl/styles.xml')
    expect(text).toContain('xl/worksheets/sheet1.xml')
    expect(text).toContain('Kopi &amp; Teh')
    expect(text).toContain('<v>472000</v>')
    expect(text).toContain('<v>25</v>')
  })
})
