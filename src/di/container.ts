import type {
  AdminRepository,
  AuthRepository,
  CatalogRepository,
  DeviceRepository,
  OrderRepository,
  OutboxRepository,
  ShiftRepository,
  SyncGateway,
} from '@/domain/repositories'
import type { ReceiptPrinter } from '@/domain/services/printer'
import { AuthApiRepository } from '@/data/repositories/auth-api'
import { DeviceApiRepository } from '@/data/repositories/device-api'
import { SyncApiGateway } from '@/data/repositories/sync-api'
import { AdminApiRepository } from '@/data/repositories/admin-api'
import { CatalogLocalRepository } from '@/data/repositories/catalog-local'
import { OrderLocalRepository } from '@/data/repositories/order-local'
import { ShiftLocalRepository } from '@/data/repositories/shift-local'
import { OutboxLocalRepository } from '@/data/repositories/outbox-local'
import { DemoAdminRepository, DemoAuthRepository, DemoDeviceRepository, DemoSyncGateway } from '@/data/demo/demo-repositories'
import { BluetoothPrinter } from '@/data/printer/bluetooth-printer'
import { BrowserPrinter } from '@/data/printer/browser-printer'

export type AppMode = 'api' | 'demo'

export interface Container {
  auth: AuthRepository
  devices: DeviceRepository
  sync: SyncGateway
  admin: AdminRepository
  catalog: CatalogLocalRepository & CatalogRepository
  orders: OrderRepository
  shifts: ShiftRepository
  outbox: OutboxRepository
  printers: { bluetooth: ReceiptPrinter; browser: ReceiptPrinter }
}

/** Komposisi: satu-satunya tempat yang tahu implementasi konkret tiap port. */
const local = {
  catalog: new CatalogLocalRepository(),
  orders: new OrderLocalRepository(),
  shifts: new ShiftLocalRepository(),
  outbox: new OutboxLocalRepository(),
  printers: { bluetooth: new BluetoothPrinter(), browser: new BrowserPrinter() },
}

const remote: Record<AppMode, Pick<Container, 'auth' | 'devices' | 'sync' | 'admin'>> = {
  api: { auth: new AuthApiRepository(), devices: new DeviceApiRepository(), sync: new SyncApiGateway(), admin: new AdminApiRepository() },
  demo: { auth: new DemoAuthRepository(), devices: new DemoDeviceRepository(), sync: new DemoSyncGateway(), admin: new DemoAdminRepository() },
}

let mode: AppMode = 'api'
export const setAppMode = (m: AppMode) => {
  mode = m
}
export const getAppMode = () => mode

export const container = (): Container => ({ ...local, ...remote[mode] })
