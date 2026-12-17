import { z } from 'zod'
import { http } from '../api/http'
import { parseResponse } from '../api/parse'
import { employeeSessionSchema } from '@/domain/entities/employee-session'
import type { EmployeeSessionGateway } from '@/domain/repositories'

export class EmployeeSessionApiGateway implements EmployeeSessionGateway {
  async start(input: { employeeId: string; startedAt?: string; force?: boolean }) {
    const { data } = await http.post('/employee-sessions', input, { authMode: 'device' })
    return parseResponse(employeeSessionSchema, data, 'sesi karyawan')
  }
  async heartbeat(id: string) {
    const { data } = await http.post(`/employee-sessions/${id}/heartbeat`, undefined, { authMode: 'device' })
    return parseResponse(employeeSessionSchema, data, 'sesi karyawan')
  }
  async end(id: string) {
    await http.post(`/employee-sessions/${id}/end`, undefined, { authMode: 'device' })
  }
  async listActive() {
    const { data } = await http.get('/employee-sessions')
    return parseResponse(z.array(employeeSessionSchema), data, 'sesi karyawan')
  }
  async endByOwner(id: string) {
    await http.delete(`/employee-sessions/${id}`)
  }
}
