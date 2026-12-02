// Tipe minimal Web Bluetooth (belum ada di lib DOM TypeScript).
type BluetoothServiceUUID = number | string
interface BluetoothRemoteGATTCharacteristic {
  uuid: string
  properties: { write: boolean; writeWithoutResponse: boolean }
  writeValueWithoutResponse(value: BufferSource): Promise<void>
  writeValueWithResponse?(value: BufferSource): Promise<void>
  writeValue(value: BufferSource): Promise<void>
}
interface BluetoothRemoteGATTService {
  uuid: string
  getCharacteristics(): Promise<BluetoothRemoteGATTCharacteristic[]>
  getCharacteristic(uuid: BluetoothServiceUUID): Promise<BluetoothRemoteGATTCharacteristic>
}
interface BluetoothRemoteGATTServer {
  connected: boolean
  connect(): Promise<BluetoothRemoteGATTServer>
  disconnect(): void
  getPrimaryServices(): Promise<BluetoothRemoteGATTService[]>
  getPrimaryService(uuid: BluetoothServiceUUID): Promise<BluetoothRemoteGATTService>
}
interface BluetoothDevice extends EventTarget {
  id: string
  name?: string
  gatt?: BluetoothRemoteGATTServer
}
interface Bluetooth {
  requestDevice(options: { acceptAllDevices?: boolean; filters?: unknown[]; optionalServices?: BluetoothServiceUUID[] }): Promise<BluetoothDevice>
  /** Perangkat yang pernah diizinkan situs ini (Chrome 85+, belum semua platform). */
  getDevices?(): Promise<BluetoothDevice[]>
}
interface Navigator {
  bluetooth?: Bluetooth
}
