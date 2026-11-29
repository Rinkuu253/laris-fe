import { compactDate } from '@/core/lib/date'

/** KSR1-20261129-0043: kode perangkat, tanggal, urutan. Tidak mungkin bentrok antar perangkat. */
export const formatReceiptNumber = (deviceCode: string, date: Date, seq: number): string =>
  `${deviceCode}-${compactDate(date)}-${String(seq).padStart(4, '0')}`
