import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { container } from '@/di/container'
import type { BluetoothTransport, PrinterKind, ReceiptLine, SystemPrintMode, SystemPrinter } from '@/domain/services/printer'

/** Alamat bawaan Laris Print Bridge di komputer kasir Windows. */
export const DEFAULT_BRIDGE_URL = 'http://127.0.0.1:9123'

const defaultBtTransport = (): BluetoothTransport =>
  typeof navigator !== 'undefined' && !!navigator.serial ? 'spp' : 'ble'

interface PrinterState {
  kind: PrinterKind
  connectedName: string | null
  autoPrint: boolean
  /** Mode printer Windows: alamat bridge dan nama printer terpilih (disimpan per perangkat). */
  bridgeUrl: string
  windowsPrinter: string | null
  windowsMode: SystemPrintMode
  /** Mode koneksi Bluetooth: SPP (Bluetooth Klasik / USB Serial) atau BLE. */
  btTransport: BluetoothTransport
  btPrinterName: string | null
  /** Label nama ramah buatan pengguna untuk printer Bluetooth SPP (karena Web Serial tidak mengirim nama perangkat). */
  btCustomName: string
  setWindowsMode: (m: SystemPrintMode) => void
  setBtTransport: (t: BluetoothTransport) => void
  setBtCustomName: (name: string) => void
  /** Sambung ulang tanpa dialog ke printer Bluetooth terakhir. */
  restore: () => Promise<void>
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
        w.configure({ url: get().bridgeUrl, printerName: get().windowsPrinter, mode: get().windowsMode })
        return w
      }
      const bluetooth = () => {
        const b = container().printers.bluetooth
        b.configure({ transport: get().btTransport })
        return b
      }
      return {
        kind: 'browser',
        connectedName: null,
        autoPrint: false,
        bridgeUrl: DEFAULT_BRIDGE_URL,
        windowsPrinter: null,
        windowsMode: 'driver',
        btTransport: defaultBtTransport(),
        btPrinterName: null,
        btCustomName: '',
        setWindowsMode: (windowsMode) => set({ windowsMode }),
        setBtCustomName: (btCustomName) => set({ btCustomName }),
        setBtTransport: (btTransport) => {
          set({ btTransport, connectedName: null, btPrinterName: null })
          if (get().kind === 'bluetooth') void get().restore()
        },
        restore: async () => {
          if (get().kind === 'bluetooth') {
            const bt = bluetooth()
            const name = await bt.restore().catch(() => null)
            if (name) {
              set({ connectedName: name, btPrinterName: name })
              return
            }
            // Di mode SPP, getPorts() selalu tersedia: bila kosong berarti izin port belum ada.
            if (get().btTransport === 'spp' && bt.supportedTransports().spp) {
              set({ connectedName: null, btPrinterName: null })
            }
            return
          }
          const p = container().printers[get().kind]
          if (!p.restore) return
          const name = await p.restore().catch(() => null)
          if (name) set({ connectedName: name })
        },
        setKind: (kind) => {
          if (kind === 'windows') {
            set({ kind, connectedName: get().windowsPrinter })
            return
          }
          if (kind === 'bluetooth') {
            const bt = bluetooth()
            const name = bt.isConnected() ? bt.deviceName() : get().btPrinterName
            set({ kind, connectedName: name })
            if (!bt.isConnected()) void get().restore()
            return
          }
          set({ kind, connectedName: null })
        },
        setAutoPrint: (autoPrint) => set({ autoPrint }),
        setBridgeUrl: (bridgeUrl) => set({ bridgeUrl }),
        setWindowsPrinter: (windowsPrinter) =>
          set({ windowsPrinter, connectedName: get().kind === 'windows' ? windowsPrinter : get().connectedName }),
        listWindowsPrinters: () => windows().listPrinters(),
        connect: async () => {
          if (get().kind === 'windows') {
            const name = await windows().connect()
            set({ windowsPrinter: name, connectedName: name })
            return
          }
          if (get().kind === 'bluetooth') {
            const name = await bluetooth().connect()
            set({ btPrinterName: name, connectedName: name })
            return
          }
          const name = await container().printers[get().kind].connect()
          set({ connectedName: name })
        },
        print: async (lines) => {
          if (get().kind === 'windows') return windows().print(lines)
          if (get().kind === 'bluetooth') {
            const bt = bluetooth()
            await bt.print(lines)
            const dName = bt.deviceName()
            if (dName && get().connectedName !== dName) set({ btPrinterName: dName, connectedName: dName })
            return
          }
          await container().printers[get().kind].print(lines)
        },
      }
    },
    {
      name: 'laris.printer',
      // v1 (2026-12-22): bayar tidak lagi langsung mencetak; yang lama ikut dimatikan sekali.
      version: 1,
      migrate: (persisted) => ({ ...(persisted as Partial<PrinterState>), autoPrint: false }) as PrinterState,
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({
        kind: s.kind,
        autoPrint: s.autoPrint,
        bridgeUrl: s.bridgeUrl,
        windowsPrinter: s.windowsPrinter,
        windowsMode: s.windowsMode,
        btTransport: s.btTransport,
        btPrinterName: s.btPrinterName,
        btCustomName: s.btCustomName,
      }),
      merge: (persisted, current) => {
        const p = persisted as Partial<PrinterState> | undefined
        const merged = { ...current, ...p }
        if (merged.kind === 'windows') merged.connectedName = merged.windowsPrinter
        else if (merged.kind === 'bluetooth') merged.connectedName = merged.btPrinterName
        return merged
      },
      onRehydrateStorage: () => () => {
        // Jalankan lewat setTimeout agar variabel usePrinterStore sudah selesai diinisialisasi.
        setTimeout(() => {
          const st = usePrinterStore.getState()
          if (st.kind === 'bluetooth') void st.restore()
        }, 0)
      },
    },
  ),
)
