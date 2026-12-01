import { z } from 'zod'
import { http } from '../api/http'
import { parseResponse } from '../api/parse'
import { deviceRegistrationSchema, deviceSchema, type RegisterDeviceInput } from '@/domain/entities/device'
import type { DeviceRepository } from '@/domain/repositories'

export class DeviceApiRepository implements DeviceRepository {
  async register(input: RegisterDeviceInput) {
    const { data } = await http.post('/devices', input)
    return parseResponse(deviceRegistrationSchema, data, 'daftar perangkat')
  }
  async list() {
    const { data } = await http.get('/devices')
    return parseResponse(z.array(deviceSchema), data, 'perangkat')
  }
  async revoke(id: string) {
    await http.delete(`/devices/${id}`)
  }
}
