import { describe, expect, it } from 'vitest'
import { activeChannels, defaultPaymentSettings, directMethods, edcReference, normalizePaymentSettings } from './payment-settings'
import { pickableTables } from './table'

describe('pengaturan pembayaran', () => {
  it('bawaan: semua metode dan kanal aktif', () => {
    expect(directMethods(defaultPaymentSettings)).toEqual(['cash', 'qris', 'edc'])
    expect(activeChannels(defaultPaymentSettings)).toEqual(['gofood', 'grabfood', 'shopeefood'])
  })

  it('tunai selalu ada, kanal mati disembunyikan, ojol mati = tanpa kanal', () => {
    const s = { ...defaultPaymentSettings, qrisOn: false, edcOn: false, channels: { gofood: true, grabfood: false, shopeefood: true } }
    expect(directMethods(s)).toEqual(['cash'])
    expect(activeChannels(s)).toEqual(['gofood', 'shopeefood'])
    expect(activeChannels({ ...s, ojolOn: false })).toEqual([])
  })

  it('bank EDC dirapikan seperti di server', () => {
    const s = normalizePaymentSettings({ ...defaultPaymentSettings, qrisLabel: ' Kopi ', edcBanks: ['BCA', ' bca ', '', 'Mandiri'] })
    expect(s.edcBanks).toEqual(['BCA', 'Mandiri'])
    expect(s.qrisLabel).toBe('Kopi')
  })

  it('referensi EDC menggabungkan bank dan kode approval', () => {
    expect(edcReference('BCA', ' 123456 ')).toBe('BCA 123456')
    expect(edcReference(null, '')).toBeNull()
    expect(edcReference('Mandiri', '')).toBe('Mandiri')
  })
})

describe('meja', () => {
  it('hanya meja aktif, urut sort lalu nama (angka alami)', () => {
    const t = (id: string, name: string, sort: number, active = true, deleted = false) => ({ id, name, area: null, sort, active, deleted })
    const out = pickableTables([t('a', '10', 1), t('b', '2', 1), t('c', 'Teras', 0), t('d', 'X', 0, false), t('e', 'Y', 0, true, true)])
    expect(out.map((x) => x.name)).toEqual(['Teras', '2', '10'])
  })
})
