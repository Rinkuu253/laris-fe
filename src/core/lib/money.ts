/** Uang selalu bilangan bulat rupiah. Tidak ada float di data. */
export type Rupiah = number

const plain = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 })

/** 22000 -> "Rp22.000" */
export const formatRupiah = (n: Rupiah): string => (n < 0 ? '−Rp' : 'Rp') + plain.format(Math.abs(n))

/** 22000 -> "22.000" (untuk struk) */
export const formatPlain = (n: Rupiah): string => (n < 0 ? '-' : '') + plain.format(Math.abs(n))

/** "Rp 22.000" / "22000" -> 22000 */
export const parseRupiah = (text: string): Rupiah => {
  const digits = String(text).replace(/\D/g, '')
  return digits ? parseInt(digits, 10) : 0
}

/** Persen (mis. 5 atau 2.5) dari jumlah, dibulatkan ke rupiah terdekat. */
export const percentOf = (amount: Rupiah, pct: number): Rupiah => Math.round((amount * pct) / 100)
