import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { container } from '@/di/container'
import type { PrinterKind, ReceiptLine } from '@/domain/services/printer'

interface PrinterState {
  kind: PrinterKind
  connectedName: string | null
  autoPrint: boolean
  setKind: (k: PrinterKind) => void
  setAutoPrint: (v: boolean) => void
  connect: () => Promise<void>
  print: (lines: ReceiptLine[]) => Promise<void>
}

export const usePrinterStore = create<PrinterState>()(
  persist(
    (set, get) => ({
      kind: 'browser',
      connectedName: null,
      autoPrint: true,
      setKind: (kind) => set({ kind, connectedName: null }),
      setAutoPrint: (autoPrint) => set({ autoPrint }),
      connect: async () => {
        const name = await container().printers[get().kind].connect()
        set({ connectedName: name })
      },
      print: async (lines) => {
        await container().printers[get().kind].print(lines)
      },
    }),
    {
      name: 'laris.printer',
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ kind: s.kind, autoPrint: s.autoPrint }),
    },
  ),
)
