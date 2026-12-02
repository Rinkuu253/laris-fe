import { uuidv7 } from '@/core/lib/id'
import { toLocalIso } from '@/core/lib/date'
import { AppError } from '@/core/lib/result'
import { memberInputSchema, type Member, type MemberForm } from '../entities/member'
import type { OutboxEntry } from '../entities/sync'
import type { MemberRepository } from '../repositories'

/**
 * Daftar member cepat dari kasir. Tersimpan di perangkat dan dikirim lewat outbox (member.created),
 * jadi tetap jalan saat offline. No HP yang sudah ada di perangkat ditolak; bentrok yang baru
 * ketahuan di server (daftar di dua tempat saat offline) ditandai untuk dirapikan pemilik.
 */
export async function registerMember(repo: MemberRepository, form: MemberForm, now = new Date()): Promise<Member> {
  const r = memberInputSchema.safeParse(form)
  if (!r.success) throw new AppError('INVALID_MEMBER', r.error.issues[0].message)
  const existing = await repo.findByPhone(r.data.phone)
  if (existing) throw new AppError('MEMBER_PHONE_TAKEN', `No HP sudah terdaftar atas nama ${existing.name}`)
  const at = toLocalIso(now)
  const member: Member = {
    id: uuidv7(now.getTime()),
    ...r.data,
    points: 0,
    visitCount: 0,
    totalSpent: 0,
    lastVisitAt: null,
    joinedAt: at,
    deleted: false,
  }
  const outbox: OutboxEntry = {
    id: uuidv7(now.getTime()),
    type: 'member.created',
    entityId: member.id,
    payload: { id: member.id, name: member.name, phone: member.phone, email: member.email, birthDate: member.birthDate, note: member.note, createdAt: at },
    createdAt: at,
    attempts: 0,
    nextAttemptAt: 0,
    status: 'pending',
  }
  await repo.register(member, outbox)
  return member
}
