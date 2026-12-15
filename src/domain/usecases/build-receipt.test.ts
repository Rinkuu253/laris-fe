import { describe, expect, it } from 'vitest'
import { buildReceipt, pairLine, receiptHeader, wrapText } from './build-receipt'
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
})
