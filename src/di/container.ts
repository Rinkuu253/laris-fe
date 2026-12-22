import type {
  AdminRepository,
  AuthRepository,
  CatalogRepository,
  DeviceRepository,
  EmployeeSessionGateway,
  MemberRepository,
  OrderRepository,
  OutboxRepository,
  ReportRepository,
  ShiftRepository,
  SyncGateway,
} from '@/domain/repositories'
import type { ReceiptPrinter, SystemPrinterBridge, ThermalBluetoothPrinter } from '@/domain/services/printer'
import { AuthApiRepository } from '@/data/repositories/auth-api'
import { DeviceApiRepository } from '@/data/repositories/device-api'
import { EmployeeSessionApiGateway } from '@/data/repositories/employee-session-api'
import { SyncApiGateway } from '@/data/repositories/sync-api'
import { AdminApiRepository } from '@/data/repositories/admin-api'
import { ReportApiRepository } from '@/data/repositories/report-api'
import { CatalogLocalRepository } from '@/data/repositories/catalog-local'
import { MemberLocalRepository } from '@/data/repositories/member-local'
import { OrderLocalRepository } from '@/data/repositories/order-local'
import { ShiftLocalRepository } from '@/data/repositories/shift-local'
import { OutboxLocalRepository } from '@/data/repositories/outbox-local'
import { DemoAdminRepository, DemoAuthRepository, DemoDeviceRepository, DemoSyncGateway } from '@/data/demo/demo-repositories'
import { BluetoothPrinter } from '@/data/printer/bluetooth-printer'
import { BrowserPrinter } from '@/data/printer/browser-printer'
import { WindowsPrinter } from '@/data/printer/windows-printer'
import { env } from '@/core/config/env'

export type AppMode = 'api' | 'demo'

export interface Container {
  auth: AuthRepository
  devices: DeviceRepository
  sync: SyncGateway
  admin: AdminRepository
  /** Null di mode lokal/demo: laporan dihitung dari data perangkat. */
  reports: ReportRepository | null
  /** Null di mode lokal/demo: tanpa server tidak ada sesi karyawan yang perlu dijaga. */
  employeeSessions: EmployeeSessionGateway | null
  catalog: CatalogLocalRepository & CatalogRepository
  orders: OrderRepository
  members: MemberRepository
  shifts: ShiftRepository
  outbox: OutboxRepository
  printers: { bluetooth: ThermalBluetoothPrinter; browser: ReceiptPrinter; windows: SystemPrinterBridge }
}

/** Komposisi: satu-satunya tempat yang tahu implementasi konkret tiap port. */
const local = {
  catalog: new CatalogLocalRepository(),
  orders: new OrderLocalRepository(),
  members: new MemberLocalRepository(),
  shifts: new ShiftLocalRepository(),
  outbox: new OutboxLocalRepository(),
  printers: { bluetooth: new BluetoothPrinter(), browser: new BrowserPrinter(), windows: new WindowsPrinter() },
}

const remote: Record<AppMode, Pick<Container, 'auth' | 'devices' | 'sync' | 'admin' | 'reports' | 'employeeSessions'>> = {
  api: {
    auth: new AuthApiRepository(),
    devices: new DeviceApiRepository(),
    sync: new SyncApiGateway(),
    admin: new AdminApiRepository(),
    reports: new ReportApiRepository(),
    employeeSessions: new EmployeeSessionApiGateway(),
  },
  demo: {
    auth: new DemoAuthRepository(),
    devices: new DemoDeviceRepository(),
    sync: new DemoSyncGateway(),
    admin: new DemoAdminRepository(),
    reports: null,
    employeeSessions: null,
  },
}

/** Tanpa VITE_API_BASE_URL, aplikasi selalu memakai penyimpanan lokal (IndexedDB). */
export const defaultAppMode: AppMode = env.apiEnabled ? 'api' : 'demo'

let mode: AppMode = defaultAppMode
/** Mode yang boleh dipakai build ini: tanpa API selalu lokal; dengan API, demo hanya bila diizinkan. */
export const allowedMode = (m: AppMode): AppMode => (!env.apiEnabled ? 'demo' : m === 'demo' && !env.demoEnabled ? 'api' : m)

export const setAppMode = (m: AppMode) => {
  mode = allowedMode(m)
}
export const getAppMode = () => mode

export const container = (): Container => ({ ...local, ...remote[mode] })

/**
 * Konfigurasi publik sebelum login (pendaftaran dibuka/ditutup lewat env ALLOW_REGISTER di backend).
 * Build dengan server selalu bertanya ke server; build lokal tanpa server memakai bawaan lokal.
 */
export const loadPublicConfig = () => (env.apiEnabled ? remote.api.auth : remote.demo.auth).publicConfig()
