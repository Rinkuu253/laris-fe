import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { container } from '@/di/container'
import type { PrinterKind, ReceiptLine, SystemPrinter } from '@/domain/services/printer'

/** Alamat bawaan Laris Print Bridge di komputer kasir Windows. */
export const DEFAULT_BRIDGE_URL = 'http://127.0.0.1:9123'

interface PrinterState {
  kind: PrinterKind
  connectedName: string | null
  autoPrint: boolean
  /** Mode printer Windows: alamat bridge dan nama printer terpilih (disimpan per perangkat). */
  bridgeUrl: string
  windowsPrinter: string | null
  setKind: (k: PrinterKind) => void
  setAutoPrint: (v: boolean) => void
  setBridgeUrl: (url: string) => void
  setWindowsPrinter: (name: string | null) => void
  listWindowsPrinters: () => Promise<SystemPrinter[]>
  connect: () => Promise<void>
  print: (lines: ReceiptLine[]) => Promise<void>
}

export const usePrinterStore = create<PrinterState>()(
  persist(
    (set, get) => {
      const windows = () => {
        const w = container().printers.windows
        w.configure({ url: get().bridgeUrl, printerName: get().windowsPrinter })
        return w
      }
      return {
        kind: 'browser',
        connectedName: null,
        autoPrint: true,
        bridgeUrl: DEFAULT_BRIDGE_URL,
        windowsPrinter: null,
        setKind: (kind) => set({ kind, connectedName: kind === 'windows' ? get().windowsPrinter : null }),
        setAutoPrint: (autoPrint) => set({ autoPrint }),
        setBridgeUrl: (bridgeUrl) => set({ bridgeUrl }),
        setWindowsPrinter: (windowsPrinter) => set({ windowsPrinter, connectedName: get().kind === 'windows' ? windowsPrinter : get().connectedName }),
        listWindowsPrinters: () => windows().listPrinters(),
        connect: async () => {
          if (get().kind === 'windows') {
            const name = await windows().connect()
            set({ windowsPrinter: name, connectedName: name })
            return
          }
          const name = await container().printers[get().kind].connect()
          set({ connectedName: name })
        },
        print: async (lines) => {
          if (get().kind === 'windows') return windows().print(lines)
          await container().printers[get().kind].print(lines)
        },
      }
    },
    {
      name: 'laris.printer',
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ kind: s.kind, autoPrint: s.autoPrint, bridgeUrl: s.bridgeUrl, windowsPrinter: s.windowsPrinter }),
      // Nama printer Windows tidak hilang saat aplikasi dibuka ulang (beda dengan Bluetooth).
      onRehydrateStorage: () => (s) => {
        if (s?.kind === 'windows') usePrinterStore.setState({ connectedName: s.windowsPrinter })
      },
    },
  ),
)
