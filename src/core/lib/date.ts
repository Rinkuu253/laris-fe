const pad = (n: number, w = 2) => String(n).padStart(w, '0')

/** ISO 8601 dengan offset zona lokal perangkat, mis. 2026-11-29T21:24:00+07:00 */
export function toLocalIso(d: Date = new Date()): string {
  const off = -d.getTimezoneOffset()
  const sign = off >= 0 ? '+' : '-'
  const abs = Math.abs(off)
  return (
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` +
    `T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}` +
    `${sign}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`
  )
}

/** 20261129 */
export const compactDate = (d: Date): string => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`

/** YYYY-MM-DD lokal */
export const isoDate = (d: Date): string => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

/** Hari bisnis (YYYY-MM-DD): berakhir 04.00, sama dengan server. */
export const businessDate = (d: Date = new Date()): string => isoDate(new Date(d.getTime() - 4 * 3_600_000))

/** 29/11/26 21.24 (gaya struk) */
export const receiptDateTime = (d: Date): string =>
  `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${String(d.getFullYear()).slice(2)} ${pad(d.getHours())}.${pad(d.getMinutes())}`

/** 21.09 */
export const clock = (d: Date): string => `${pad(d.getHours())}.${pad(d.getMinutes())}`

/** Minggu, 29 Nov 2026 */
export const longDate = (d: Date, locale = 'id-ID'): string =>
  new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' }).format(d)
