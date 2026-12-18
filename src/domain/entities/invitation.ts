import { z } from 'zod'
import { idSchema } from './common'

/** Undangan akun kafe (sesuai /admin/invitations di backend). */
export const invitationStatusSchema = z.enum(['pending', 'accepted', 'revoked', 'expired'])
export type InvitationStatus = z.infer<typeof invitationStatusSchema>

export const invitationSchema = z.object({
  id: idSchema,
  email: z.string(),
  cafeName: z.string().nullable(),
  status: invitationStatusSchema,
  expiresAt: z.string(),
  acceptedAt: z.string().nullable(),
  revokedAt: z.string().nullable(),
  createdAt: z.string(),
})
export type Invitation = z.infer<typeof invitationSchema>

/** Tautan undangan hanya tampil sekali (saat dibuat/diterbitkan ulang). */
export const issuedInvitationSchema = z.object({
  invitation: invitationSchema,
  inviteUrl: z.string(),
  emailSent: z.boolean(),
  emailError: z.string().nullable(),
})
export type IssuedInvitation = z.infer<typeof issuedInvitationSchema>

export const invitationPreviewSchema = z.object({ email: z.string(), cafeName: z.string().nullable(), expiresAt: z.string() })
export type InvitationPreview = z.infer<typeof invitationPreviewSchema>

export const inviteInputSchema = z.object({
  email: z.email('Format email belum benar'),
  cafeName: z.string().trim().max(60),
  sendEmail: z.boolean(),
})
export type InviteInput = z.infer<typeof inviteInputSchema>
