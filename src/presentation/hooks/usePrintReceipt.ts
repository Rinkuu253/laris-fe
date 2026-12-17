import { useCallback, useState } from 'react'
import type { ReceiptLine } from '@/domain/receipt'
import { errorMessage, isAppError } from '@/core/lib/result'
import { usePrinterStore } from '../stores/printer-store'

export type PrintResult = { status: 'ok' } | { status: 'cancelled' } | { status: 'failed'; message: string }

/**
 * Satu pintu untuk mencetak dari halaman mana pun: kirim `ReceiptLine[]`
 * (dari `@/domain/receipt`) ke printer pilihan perangkat ini (Bluetooth,
 * printer Windows, atau dialog browser). Tidak pernah melempar galat:
 * pembatalan pemilih printer dikembalikan sebagai `cancelled`.
 */
export function usePrintReceipt() {
  const print = usePrinterStore((s) => s.print)
  const [printing, setPrinting] = useState(false)
  const run = useCallback(
    async (lines: ReceiptLine[]): Promise<PrintResult> => {
      setPrinting(true)
      try {
        await print(lines)
        return { status: 'ok' }
      } catch (e) {
        if (isAppError(e) && e.code === 'PICKER_CANCELLED') return { status: 'cancelled' }
        return { status: 'failed', message: errorMessage(e) }
      } finally {
        setPrinting(false)
      }
    },
    [print],
  )
  return { print: run, printing }
}
