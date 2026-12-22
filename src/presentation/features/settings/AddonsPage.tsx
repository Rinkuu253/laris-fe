import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { Badge, Button, Card, Dialog, Icon, MoneyField, Segmented, Switch, TextField } from '../../components/ui'
import { ErrorBox } from '../auth/LoginPage'
import { ConfirmDialog, FormButtons, MenuPicker, MoveButton, PageHeader, SearchBox } from './shared'
import { AddonGroupsPanel } from './AddonGroupsPanel'
import { useSyncStore } from '../../stores/sync-store'
import { container } from '@/di/container'
import { sharedAddonInputSchema, type MenuItem, type SharedAddon, type SharedAddonInput } from '@/domain/entities/menu'
import { formatRupiah } from '@/core/lib/money'
import { errorMessage } from '@/core/lib/result'
import { useT, useTErr } from '../../i18n/useT'

type Target = { mode: 'new' } | { mode: 'edit'; addon: SharedAddon }

const usersOf = (menu: MenuItem[], id: string) => menu.filter((m) => (m.addonIds ?? []).includes(id))

/** Halaman Add-on: kategori (wajib/opsional, pilih satu/lebih) dan add-on satuan yang selalu opsional. */
export function AddonsPage() {
  const t = useT()
  const [tab, setTab] = useState<'groups' | 'single'>('groups')
  const tabs = (
    <Segmented
      size="sm"
      label={t('add.tabs')}
      value={tab}
      onChange={setTab}
      options={[
        { value: 'groups', label: t('grp.tab') },
        { value: 'single', label: t('add.tab') },
      ]}
    />
  )
  return tab === 'groups' ? <AddonGroupsPanel tabs={tabs} /> : <SharedAddonsPanel tabs={tabs} />
}

/** Add-on bersama: satu daftar, dipasang ke banyak menu. Harga diubah sekali untuk semua menu. */
function SharedAddonsPanel({ tabs }: { tabs: ReactNode }) {
  const t = useT()
  const te = useTErr()
  const [list, setList] = useState<SharedAddon[]>([])
  const [menu, setMenu] = useState<MenuItem[]>([])
  const [error, setError] = useState<string | null>(null)
  const [q, setQ] = useState('')
  const [dialog, setDialog] = useState<Target | null>(null)
  const [del, setDel] = useState<SharedAddon | null>(null)

  const load = useCallback(() => {
    const a = container().admin
    Promise.all([a.sharedAddons(), a.menuItems()])
      .then(([x, m]) => {
        setList(x)
        setMenu(m)
      })
      .catch((e) => setError(errorMessage(e)))
  }, [])
  useEffect(load, [load])

  const after = () => {
    setError(null)
    load()
    void useSyncStore.getState().syncNow({ pull: true })
  }
  const run = async (fn: () => Promise<unknown>) => {
    try {
      await fn()
      after()
    } catch (e) {
      setError(errorMessage(e))
    }
  }

  const visible = useMemo(() => {
    const k = q.trim().toLowerCase()
    return list.filter((x) => !k || x.name.toLowerCase().includes(k))
  }, [list, q])

  const move = (i: number, j: number) =>
    run(async () => {
      const order = list.map((x) => x.id)
      ;[order[i], order[j]] = [order[j], order[i]]
      const admin = container().admin
      await Promise.all(order.map((id, k) => (list.find((x) => x.id === id)!.sort !== k + 1 ? admin.updateSharedAddon(id, { sort: k + 1 }) : null)))
    })

  return (
    <div className="mx-auto flex max-w-[1160px] flex-col gap-3 md:h-[calc(100dvh-56px-28px)] md:overflow-hidden lg:h-[calc(100dvh-64px-48px)] lg:gap-4">
      <PageHeader
        title={t('add.title')}
        sub={t('add.sub')}
        action={
          <Button size="lg" onClick={() => setDialog({ mode: 'new' })}>
            <Icon name="plus" /> {t('add.add')}
          </Button>
        }
      />
      {error && <ErrorBox text={te(error)!} />}
      <div className="flex flex-none flex-wrap items-center gap-2">
        {tabs}
        {list.length > 0 && <SearchBox value={q} onChange={setQ} label={t('add.search')} />}
      </div>
      <Card className="scroll-touch min-h-0 flex-1 overflow-auto p-0">
        <table className="w-full min-w-[640px] border-collapse text-xs md:text-[13px] lg:text-sm">
          <thead className="sticky top-0 z-10 bg-page">
            <tr className="border-b border-line text-left text-xs text-ink-muted">
              <th className="px-4 py-3 font-bold">{t('add.col.name')}</th>
              <th className="px-3.5 py-3 text-right font-bold">{t('add.col.price')}</th>
              <th className="px-3.5 py-3 font-bold">{t('add.col.usedBy')}</th>
              <th className="px-3.5 py-3 font-bold">{t('common.status')}</th>
              <th className="px-4 py-3 text-right font-bold">{t('common.actions')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line-soft">
            {visible.map((x) => {
              const i = list.indexOf(x)
              const users = usersOf(menu, x.id)
              return (
                <tr key={x.id}>
                  <td className="px-4 py-2.5 font-bold">{x.name}</td>
                  <td className="px-3.5 py-2.5 text-right font-semibold whitespace-nowrap">{formatRupiah(x.price)}</td>
                  <td className="max-w-[300px] px-3.5 py-2.5 text-ink-soft">
                    {users.length ? (
                      <>
                        <span className="block font-semibold text-ink">{t('add.usedCount', { count: users.length })}</span>
                        <span className="block truncate text-[12px]">{users.map((m) => m.name).join(', ')}</span>
                      </>
                    ) : (
                      <span className="text-[12px] text-ink-muted">{t('add.unused')}</span>
                    )}
                  </td>
                  <td className="px-3.5 py-2">
                    <button
                      type="button"
                      aria-pressed={x.available}
                      onClick={() => run(() => container().admin.updateSharedAddon(x.id, { available: !x.available }))}
                      className="flex min-h-9 cursor-pointer items-center border-0 bg-transparent p-0"
                      title={t('menu.tapToChange')}
                    >
                      <Badge tone={x.available ? 'success' : 'warning'}>{x.available ? t('menu.available') : t('menu.soldOut')}</Badge>
                    </button>
                  </td>
                  <td className="px-4 py-2 text-right whitespace-nowrap">
                    {!q && (
                      <>
                        <MoveButton label={t('add.moveUp', { name: x.name })} up disabled={i === 0} onClick={() => move(i, i - 1)} />
                        <MoveButton label={t('add.moveDown', { name: x.name })} disabled={i === list.length - 1} onClick={() => move(i, i + 1)} />{' '}
                      </>
                    )}
                    <Button variant="secondary" size="sm" onClick={() => setDialog({ mode: 'edit', addon: x })}>
                      {t('common.edit')}
                    </Button>{' '}
                    <Button variant="danger" size="sm" onClick={() => setDel(x)}>
                      {t('common.delete')}
                    </Button>
                  </td>
                </tr>
              )
            })}
            {visible.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-sm text-ink-muted">
                  {list.length ? t('add.noMatch') : t('add.empty')}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </Card>
      <Dialog open={!!dialog} onClose={() => setDialog(null)} title={dialog?.mode === 'edit' ? t('add.editTitle', { name: dialog.addon.name }) : t('add.add')} className="max-w-[560px]">
        {dialog && <AddonForm key={dialog.mode === 'edit' ? dialog.addon.id : 'new'} target={dialog} menu={menu} onClose={() => setDialog(null)} onDone={after} />}
      </Dialog>
      <ConfirmDialog
        open={!!del}
        title={t('add.delTitle', { name: del?.name ?? '' })}
        description={t('add.delDesc')}
        confirmLabel={t('common.delete')}
        onClose={() => setDel(null)}
        onConfirm={() =>
          del &&
          run(async () => {
            const admin = container().admin
            // Lepas dari menu dulu supaya daftar add-on menu tetap bersih.
            await Promise.all(usersOf(menu, del.id).map((m) => admin.updateMenuItem(m.id, { addonIds: m.addonIds.filter((id) => id !== del.id) })))
            await admin.deleteSharedAddon(del.id)
          })
        }
      />
    </div>
  )
}

function AddonForm({ target, menu, onClose, onDone }: { target: Target; menu: MenuItem[]; onClose: () => void; onDone: () => void }) {
  const t = useT()
  const te = useTErr()
  const [v, setV] = useState<SharedAddonInput>(
    target.mode === 'edit' ? { name: target.addon.name, price: target.addon.price, available: target.addon.available } : { name: '', price: 0, available: true },
  )
  const initialUsers = target.mode === 'edit' ? usersOf(menu, target.addon.id).map((m) => m.id) : []
  const [picked, setPicked] = useState<Set<string>>(new Set(initialUsers))
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const r = sharedAddonInputSchema.safeParse(v)
    if (!r.success) return setErrors(Object.fromEntries(r.error.issues.map((i) => [String(i.path[0]), i.message])))
    setErrors({})
    setBusy(true)
    try {
      const a = container().admin
      const saved = target.mode === 'edit' ? await a.updateSharedAddon(target.addon.id, r.data) : await a.createSharedAddon(r.data)
      // Pasang/lepas di menu yang berubah saja.
      const changed = menu.filter((m) => (m.addonIds ?? []).includes(saved.id) !== picked.has(m.id))
      await Promise.all(
        changed.map((m) => {
          const ids = m.addonIds ?? []
          return a.updateMenuItem(m.id, { addonIds: picked.has(m.id) ? [...ids, saved.id] : ids.filter((id) => id !== saved.id) })
        }),
      )
      onDone()
      onClose()
    } catch (x) {
      setErr(errorMessage(x))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
      <div className="flex flex-wrap gap-3">
        <TextField
          wrapperClassName="flex-[2_1_220px]"
          label={t('add.name')}
          placeholder={t('add.namePlaceholder')}
          value={v.name}
          maxLength={30}
          onChange={(e) => setV({ ...v, name: e.target.value })}
          error={te(errors.name)}
          autoFocus
        />
        <div className="flex-[1_1_140px]">
          <MoneyField label={t('add.col.price')} value={v.price} onValueChange={(n) => setV({ ...v, price: n })} error={te(errors.price)} />
        </div>
      </div>
      <Switch label={t('menu.available')} hint={t('add.availableHint')} checked={v.available} onChange={(on) => setV({ ...v, available: on })} />
      <MenuPicker menu={menu} picked={picked} onChange={setPicked} hint={t('add.menusHint')} />
      {err && <ErrorBox text={te(err)!} />}
      <FormButtons onClose={onClose} busy={busy} label={t('common.save')} />
    </form>
  )
}
