import { z } from 'zod'
import { http } from '../api/http'
import { parseResponse } from '../api/parse'
import { authSessionSchema, type AcceptInviteInput, type AuthSession } from '@/domain/entities/auth'
import {
  invitationPreviewSchema,
  invitationSchema,
  issuedInvitationSchema,
  type InviteInput,
} from '@/domain/entities/invitation'

/**
 * Undangan akun kafe. Hanya ada di mode server: daftar publik ditutup, admin platform mengundang email.
 */
export const invitationApi = {
  async list() {
    const { data } = await http.get('/admin/invitations')
    return parseResponse(z.array(invitationSchema), data, 'undangan')
  },
  async create(input: InviteInput) {
    const { data } = await http.post('/admin/invitations', { email: input.email.trim(), cafeName: input.cafeName.trim() || null, sendEmail: input.sendEmail })
    return parseResponse(issuedInvitationSchema, data, 'undangan')
  },
  async renew(id: string, sendEmail: boolean) {
    const { data } = await http.post(`/admin/invitations/${id}/renew`, { sendEmail })
    return parseResponse(issuedInvitationSchema, data, 'undangan')
  },
  async revoke(id: string) {
    const { data } = await http.delete(`/admin/invitations/${id}`)
    return parseResponse(invitationSchema, data, 'undangan')
  },
  async preview(token: string) {
    const { data } = await http.get(`/invitations/${encodeURIComponent(token)}`, { authMode: 'none' })
    return parseResponse(invitationPreviewSchema, data, 'undangan')
  },
  async accept(token: string, input: AcceptInviteInput): Promise<AuthSession> {
    const { data } = await http.post(`/invitations/${encodeURIComponent(token)}/accept`, input, { authMode: 'none' })
    return parseResponse(authSessionSchema, data, 'undangan')
  },
  /** Data akun terbaru (mis. isPlatformAdmin untuk sesi yang tersimpan sebelum fitur ini). */
  async me() {
    const { data } = await http.get('/auth/me')
    return parseResponse(authSessionSchema.pick({ tenant: true, owner: true }), data, 'akun')
  },
}
