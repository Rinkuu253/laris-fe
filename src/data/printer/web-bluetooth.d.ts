// Tipe minimal Web Bluetooth (belum ada di lib DOM TypeScript).
interface BluetoothRemoteGATTCharacteristic {
  properties: { write: boolean; writeWithoutResponse: boolean }
  writeValueWithoutResponse(value: BufferSource): Promise<void>
  writeValue(value: BufferSource): Promise<void>
}
interface BluetoothRemoteGATTService {
  getCharacteristics(): Promise<BluetoothRemoteGATTCharacteristic[]>
}
interface BluetoothRemoteGATTServer {
  connected: boolean
  connect(): Promise<BluetoothRemoteGATTServer>
  getPrimaryServices(): Promise<BluetoothRemoteGATTService[]>
}
interface BluetoothDevice {
  name?: string
  gatt?: BluetoothRemoteGATTServer
}
interface Bluetooth {
  requestDevice(options: { acceptAllDevices?: boolean; filters?: unknown[]; optionalServices?: Array<string | number> }): Promise<BluetoothDevice>
}
interface Navigator {
  bluetooth?: Bluetooth
}
