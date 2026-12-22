import { describe, expect, it } from 'vitest'
import { buildCashRecap, buildKitchenTicket, buildReceipt, pairLine, ReceiptBuilder, receiptHeader, wrapText, type ReceiptLine } from '.'
import { encodeEscPos } from '@/data/printer/escpos'
import { defaultReceiptSettings } from '../entities/receipt-settings'
import { defaultOutletProfile } from '../entities/outlet-profile'
import type { PaidOrder } from '../entities/order'

describe('struk 58mm', () => {
  it('membungkus teks ke 32 kolom', () => {
    const out = wrapText('Terima kasih sudah mampir ke kafe kami, sampai jumpa lagi!', 32)
    expect(out.every((l) => l.length <= 32)).toBe(true)
    expect(out.join(' ')).toBe('Terima kasih sudah mampir ke kafe kami, sampai jumpa lagi!')
  })

  it('baris kiri-kanan selalu 32 karakter', () => {
    expect(pairLine('Subtotal', '76.000', 32)).toHaveLength(32)
    expect(pairLine('Nama menu yang sangat panjang sekali', '1.000.000', 32)).toHaveLength(32)
  })

  it('mencetak deskripsi custom dan kembalian', () => {
    const order: PaidOrder = {
      id: 'o', number: 'KSR1-20261129-0001', deviceId: 'd', shiftId: 's', employeeId: 'e', employeeName: 'Rina',
      orderType: 'dine_in', channel: null, table: null, taxIncluded: false, createdAt: '2026-11-29T21:00:00+07:00', paidAt: '2026-11-29T21:24:00+07:00', syncStatus: 'local',
      subtotal: 18000, discount: 0, itemDiscount: 0, serviceCharge: 0, tax: 0, rounding: 0, total: 18000,
      lines: [{ id: 'l', menuItemId: null, isCustom: true, name: 'Teh tarik less sugar', unitPrice: 18000, menuPrice: null, qty: 1, note: null, addons: [] }],
      payments: [{ id: 'p', method: 'cash', amount: 18000, received: 20000, change: 2000, reference: null }],
    }
    const text = buildReceipt(order, defaultReceiptSettings, { ...defaultOutletProfile('Kopi Mat'), phone: '0812', social: 'IG @kopimat' })
      .map((l) => (l.kind === 'text' ? l.text : l.kind === 'pair' ? `${l.left} ${l.right}` : ''))
      .join('\n')
    expect(text).toContain('KOPI MAT')
    expect(text).toContain('0812 · IG @kopimat')
    expect(text).toContain('Teh tarik less sugar')
    expect(text).toContain('Kembali 2.000')
  })

  it('nama outlet panjang (> 16 huruf) tidak terpotong di struk maupun ESC/POS', () => {
    const lines = receiptHeader(defaultOutletProfile('Tentang Kopi Carwash'), '')
    expect(lines[0]).toMatchObject({ kind: 'text', text: 'TENTANG KOPI CARWASH', bold: true, tall: true })
    const bytes = encodeEscPos(lines)
    const decoded = new TextDecoder().decode(bytes)
    expect(decoded).toContain('TENTANG KOPI CARWASH')
  })

  it('builder: judul pendek big, judul panjang tall, TOTAL tebal dan tinggi', () => {
    const short = new ReceiptBuilder().title('Kopi Mat').build()
    expect(short[0]).toMatchObject({ kind: 'text', text: 'KOPI MAT', big: true, bold: true, align: 'center' })
    const long = new ReceiptBuilder().title('Tentang Kopi Carwash').build()
    expect(long[0]).toMatchObject({ text: 'TENTANG KOPI CARWASH', tall: true, bold: true })
    const total = new ReceiptBuilder().total('TOTAL', '50.000').build()
    expect(total.map((l) => l.kind)).toEqual(['divider', 'pair', 'divider'])
    expect(total[1]).toMatchObject({ bold: true, tall: true })
  })

  it('cetak pesanan: besar, tanpa harga, add-on dan catatan ikut, muat 32 kolom', () => {
    const order: PaidOrder = {
      id: 'o', number: 'KSR1-20261222-0043', deviceId: 'd', shiftId: 's', employeeId: 'e', employeeName: 'Rina',
      orderType: 'dine_in', channel: null, table: '5', taxIncluded: false, createdAt: '2026-12-22T21:00:00+07:00', paidAt: '2026-12-22T21:24:00+07:00', syncStatus: 'local',
      subtotal: 81000, discount: 0, itemDiscount: 0, serviceCharge: 0, tax: 0, rounding: 0, total: 81000,
      lines: [
        { id: 'l1', menuItemId: 'm', isCustom: false, name: 'Kopi Susu Gula Aren Spesial Ukuran Besar', unitPrice: 22000, menuPrice: 22000, qty: 12, note: 'es batu sedikit saja dan gulanya dipisah di gelas kecil', addons: [{ addonId: 'a', name: 'Extra shot', price: 5000, isCustom: false }] },
        { id: 'l2', menuItemId: 'n', isCustom: false, name: 'Americano', unitPrice: 20000, menuPrice: 20000, qty: 1, note: null, addons: [] },
      ],
      payments: [{ id: 'p', method: 'cash', amount: 81000, received: 100000, change: 19000, reference: null }],
    }
    const lines = buildKitchenTicket(order)
    expect(fits(lines)).toBe(true)
    expect(lines).toContainEqual({ kind: 'text', text: '#0043', align: 'center', bold: true, big: true })
    expect(lines).toContainEqual({ kind: 'text', text: 'MEJA 5', align: 'center', bold: true, big: true })
    expect(flat(lines)).toMatch(/^KSR1 · \d{2}\.\d{2}$/m)
    expect(flat(lines)).not.toContain('20261222')
    const printed = new TextDecoder().decode(encodeEscPos(lines))
    expect(printed).toContain('12x Kopi Susu Gula Aren Spesial')
    expect(printed).toContain('    Ukuran Besar')
    expect(printed).toContain('   + Extra shot')
    expect(printed).toContain('   * es batu sedikit saja')
    expect(printed).not.toMatch(/\d\.000|Rp|TOTAL|Tunai/)
    const ojol = buildKitchenTicket({ ...order, orderType: 'online', channel: 'gofood', table: null })
    expect(ojol).toContainEqual({ kind: 'text', text: 'GOFOOD', align: 'center', bold: true, big: true })
  })

  it('rekap kas muat 32 kolom dan selisih dihitung dari fisik - seharusnya', () => {
    const lines = buildCashRecap({
      outletName: 'Kopi Mat', printedAt: new Date('2026-12-17T20:00:00+07:00'), cashierName: 'Rina Kasir Dengan Nama Sangat Panjang',
      shiftOpenedAt: '2026-12-17T08:00:00+07:00', sales: { cash: 1250000, qris: 300000, edc: 0, ojol: 85000, total: 1635000 },
      openingCash: 200000, cashIn: 50000, cashOut: 20000, expectedCash: 1480000, actualCash: 1475000,
    })
    expect(fits(lines)).toBe(true)
    const text = flat(lines)
    expect(text).toContain('Ojek Online')
    expect(text).toContain('Selisih')
    expect(text).toContain('-Rp5.000')
    expect(lines.at(-1)).toEqual({ kind: 'feed', lines: 4 })
  })
})

const flat = (lines: ReceiptLine[]) =>
  lines.map((l) => (l.kind === 'text' ? l.text : l.kind === 'pair' ? pairLine(l.left, l.right, 32) : '')).join('\n')
const fits = (lines: ReceiptLine[]) =>
  lines.every((l) => l.kind !== 'text' || l.text.length <= (l.big ? 16 : 32)) &&
  lines.every((l) => l.kind !== 'pair' || pairLine(l.left, l.right, 32).length <= 32)
