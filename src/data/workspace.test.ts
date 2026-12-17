import { beforeEach, describe, expect, it } from 'vitest'
import { db } from './db/database'
import { CatalogLocalRepository } from './repositories/catalog-local'
import { DemoAuthRepository, DemoSyncGateway } from './demo/demo-repositories'
import { enterWorkspace } from '@/presentation/stores/workspace'
import { useSessionStore } from '@/presentation/stores/session-store'

// Data akun kafe sebelumnya (mis. data demo) tidak boleh tampil di akun baru.
describe('isolasi data per akun dan onboarding lokal', () => {
  const auth = new DemoAuthRepository()
  const catalog = new CatalogLocalRepository()
  const pull = async () => catalog.applyPull(await new DemoSyncGateway().pull())

  beforeEach(async () => {
    await Promise.all(db.tables.map((t) => t.clear()))
    localStorage.clear()
  })

  it('pindah dari demo ke akun lain mengosongkan karyawan dan menu demo', async () => {
    const demo = await auth.login({ email: 'demo@laris.id', password: 'demo-demo' })
    await enterWorkspace('demo', demo.tenant.id)
    useSessionStore.getState().setDevice({ id: 'd', name: 'Tablet', code: 'KSR1' }, 'tok')
    await pull()
    expect((await catalog.employees()).map((e) => e.name)).toContain('Budi')

    await enterWorkspace('api', 'tenant-baru')
    expect(await catalog.employees()).toHaveLength(0)
    expect(await catalog.menuItems()).toHaveLength(0)
    expect(useSessionStore.getState().device).toBeNull()

    // Masuk lagi ke akun yang sama tidak menghapus apa pun.
    await db.categories.put({ id: 'c1', name: 'Kopi', sort: 1, deleted: false })
    await enterWorkspace('api', 'tenant-baru')
    expect(await catalog.categories()).toHaveLength(1)
  })

  it('akun lokal baru mulai kosong, wajib PIN pemilik sebelum selesai onboarding', async () => {
    const s = await auth.register({ cafeName: 'Kafe Baru', ownerName: 'Ani', email: 'ani@contoh.id', password: 'rahasia123' })
    expect(s.tenant.onboardedAt).toBeNull()
    const st = await auth.onboardingStatus()
    expect(st.progress.ownerPin).toBe(false)
    expect(st.progress.menu).toBe(false)
    await expect(auth.completeOnboarding()).rejects.toThrow('Buat PIN pemilik')

    await auth.setOwnerPin({ name: 'Ani', pin: '258036' })
    await auth.setOwnerPin({ name: 'Ani S', pin: '258147' })
    await pull()
    const emps = await catalog.employees()
    expect(emps.map((e) => [e.name, e.role])).toEqual([['Ani S', 'pemilik']])

    const done = await auth.completeOnboarding()
    const again = await auth.login({ email: 'ani@contoh.id', password: 'rahasia123' })
    expect(again.tenant.onboardedAt).toBe(done.onboardedAt)
  })
})

describe('PIN 6 digit', async () => {
  const { pinSchema } = await import('@/domain/entities/employee')
  it('menolak 4 digit dan PIN mudah ditebak', () => {
    expect(pinSchema.safeParse('2468').success).toBe(false)
    expect(pinSchema.safeParse('123456').success).toBe(false)
    expect(pinSchema.safeParse('654321').success).toBe(false)
    expect(pinSchema.safeParse('777777').success).toBe(false)
    expect(pinSchema.safeParse('258036').success).toBe(true)
  })
})
