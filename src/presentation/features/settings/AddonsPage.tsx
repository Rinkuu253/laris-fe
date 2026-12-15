import { useCallback, useEffect, useMemo, useState } from 'react'
import { Badge, Button, Card, Dialog, Icon, MoneyField, Switch, TextField } from '../../components/ui'
import { ErrorBox } from '../auth/LoginPage'
import { ConfirmDialog, FormButtons, PageHeader, SearchBox } from './shared'
import { useSyncStore } from '../../stores/sync-store'
import { container } from '@/di/container'
import { sharedAddonInputSchema, type MenuItem, type SharedAddon, type SharedAddonInput } from '@/domain/entities/menu'
import { formatRupiah } from '@/core/lib/money'
import { errorMessage } from '@/core/lib/result'
import { cn } from '@/core/lib/cn'
import { useT, useTErr } from '../../i18n/useT'

type Target = { mode: 'new' } | { mode: 'edit'; addon: SharedAddon }

const usersOf = (menu: MenuItem[], id: string) => menu.filter((m) => (m.addonIds ?? []).includes(id))

/** Add-on bersama: satu daftar, dipasang ke banyak menu. Harga diubah sekali untuk semua menu. */
export function AddonsPage() {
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
      {list.length > 0 && (
        <div className="flex flex-none flex-wrap items-center gap-2">
          <SearchBox value={q} onChange={setQ} label={t('add.search')} />
        </div>
      )}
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

function MoveButton({ label, up, disabled, onClick }: { label: string; up?: boolean; disabled: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="inline-flex size-11 cursor-pointer items-center justify-center rounded-control border-0 bg-transparent align-middle text-ink-soft hover:bg-sunken active:bg-sunken disabled:cursor-not-allowed disabled:opacity-30"
    >
      <Icon name="back" size={18} className={cn(up ? 'rotate-90' : '-rotate-90')} />
    </button>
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
  const sortedMenu = useMemo(() => [...menu].sort((a, b) => a.name.localeCompare(b.name, 'id')), [menu])
  const toggle = (id: string) =>
    setPicked((s) => {
      const n = new Set(s)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })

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
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <span className="text-sm font-semibold">{t('add.menus')}</span>
          {menu.length > 0 && (
            <span className="flex gap-1">
              <Button variant="ghost" size="sm" onClick={() => setPicked(new Set(menu.map((m) => m.id)))}>
                {t('add.selectAll')}
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setPicked(new Set())}>
                {t('add.clearAll')}
              </Button>
            </span>
          )}
        </div>
        <span className="text-[13px] text-ink-muted">{t('add.menusHint')}</span>
        {menu.length === 0 ? (
          <p className="m-0 text-sm text-ink-muted">{t('add.noMenu')}</p>
        ) : (
          <div className="grid max-h-[260px] grid-cols-1 gap-1 overflow-y-auto rounded-control border border-line p-1 sm:grid-cols-2">
            {sortedMenu.map((m) => (
              <label key={m.id} className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-control px-2.5 text-[15px] hover:bg-sunken">
                <input type="checkbox" checked={picked.has(m.id)} onChange={() => toggle(m.id)} className="size-5 accent-[var(--color-brand)]" />
                <span className="min-w-0 truncate">{m.name}</span>
              </label>
            ))}
          </div>
        )}
      </div>
      {err && <ErrorBox text={te(err)!} />}
      <FormButtons onClose={onClose} busy={busy} label={t('common.save')} />
    </form>
  )
}
