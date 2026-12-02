import { db } from '../db/database'
import { defaultMemberSettings, memberSettingsSchema, type Member, type MemberSettings } from '@/domain/entities/member'
import type { OutboxEntry } from '@/domain/entities/sync'
import type { MemberRepository } from '@/domain/repositories'

export const MEMBER_SETTINGS_KEY = 'memberSettings'

export class MemberLocalRepository implements MemberRepository {
  async list() {
    return (await db.members.orderBy('name').toArray()).filter((m) => !m.deleted)
  }
  async settings(): Promise<MemberSettings> {
    const parsed = memberSettingsSchema.safeParse((await db.kv.get(MEMBER_SETTINGS_KEY))?.value)
    return parsed.success ? parsed.data : defaultMemberSettings
  }
  async findByPhone(phone: string) {
    return (await db.members.where('phone').equals(phone).toArray()).find((m) => !m.deleted)
  }
  async register(member: Member, outbox: OutboxEntry) {
    await db.transaction('rw', db.members, db.outbox, async () => {
      await db.members.add(member)
      await db.outbox.add(outbox)
    })
  }
}
