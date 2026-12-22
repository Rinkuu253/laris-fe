import { useCallback, useEffect, useMemo, useState } from 'react'
import { Badge, Button, Card, CardTitle, Dialog, Icon, MoneyField, SelectField, Switch, TextField } from '../../components/ui'
import { AdminPageHeader } from '../../components/layout/AdminHeaderContext'
import { ErrorBox } from '../auth/LoginPage'
import { useSyncStore } from '../../stores/sync-store'
import { container } from '@/di/container'
import { categoryInputSchema, menuItemInputSchema, type AddonGroup, type Category, type MenuItem, type MenuItemInput, type SharedAddon } from '@/domain/entities/menu'
import { formatRupiah } from '@/core/lib/money'
import { errorMessage } from '@/core/lib/result'
import { groupRuleText } from './addon-group-text'
import { cn } from '@/core/lib/cn'
import { useT, useTErr } from '../../i18n/useT'
import { Link } from 'react-router-dom'

type ItemTarget = { mode: 'new' } | { mode: 'edit'; item: MenuItem }
type CatTarget = { mode: 'new' } | { mode: 'edit'; cat: Category }
type DelTarget = { kind: 'item'; item: MenuItem } | { kind: 'cat'; cat: Category }

/** Master data menu: kategori, item, harga, harga ojol, add-on, dan status habis. Sampai ke kasir saat sinkron. */
export function MenuPage() {
  const t = useT()
  const te = useTErr()
  const [cats, setCats] = useState<Category[]>([])
  const [items, setItems] = useState<MenuItem[]>([])
  const [shared, setShared] = useState<SharedAddon[]>([])
  const [groups, setGroups] = useState<AddonGroup[]>([])
  const [error, setError] = useState<string | null>(null)
  const [filter, setFilter] = useState('all')
  const [q, setQ] = useState('')
  const [itemDialog, setItemDialog] = useState<ItemTarget | null>(null)
  const [catDialog, setCatDialog] = useState<CatTarget | null>(null)
  const [del, setDel] = useState<DelTarget | null>(null)
  const [dragCatIdx, setDragCatIdx] = useState<number | null>(null)
  const [overCatIdx, setOverCatIdx] = useState<number | null>(null)

  const load = useCallback(() => {
    const a = container().admin
    Promise.all([a.categories(), a.menuItems(), a.sharedAddons(), a.addonGroups()])
      .then(([c, m, sh, gr]) => {
        setCats(c)
        setItems(m)
        setShared(sh)
        setGroups(gr)
      })
      .catch((e) => setError(errorMessage(e)))
  }, [])
  useEffect(load, [load])

  /** Muat ulang daftar, lalu tarik ke salinan lokal supaya kasir langsung melihat perubahan. */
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

  const catName = (id: string) => cats.find((c) => c.id === id)?.name ?? '—'
  const visible = useMemo(() => {
    const catRank = new Map(cats.map((c, idx) => [c.id, idx]))
    return items
      .filter((m) => (filter === 'all' || m.categoryId === filter) && m.name.toLowerCase().includes(q.trim().toLowerCase()))
      .sort((a, b) => {
        const ra = catRank.get(a.categoryId) ?? 999
        const rb = catRank.get(b.categoryId) ?? 999
        if (ra !== rb) return ra - rb
        return a.name.localeCompare(b.name, 'id')
      })
  }, [items, cats, filter, q])
  const countIn = (id: string) => items.filter((m) => m.categoryId === id).length

  const reorderCategory = (fromIdx: number, toIdx: number) => {
    if (fromIdx === toIdx || fromIdx < 0 || toIdx < 0) return
    const next = [...cats]
    const [moved] = next.splice(fromIdx, 1)
    next.splice(toIdx, 0, moved)
    setCats(next)
    void run(async () => {
      const admin = container().admin
      for (let idx = 0; idx < next.length; idx++) {
        await admin.updateCategory(next[idx].id, { sort: idx + 1 })
      }
    })
  }

  return (
    <div className="mx-auto flex max-w-[1160px] flex-col gap-2.5 md:h-[calc(100dvh-56px-28px)] md:overflow-hidden lg:h-[calc(100dvh-64px-48px)] lg:gap-4">
      <AdminPageHeader
        title={t('menu.title')}
        subtitle={t('menu.sub')}
        actions={
          <Button size="md" onClick={() => setItemDialog({ mode: 'new' })} disabled={!cats.length}>
            <Icon name="plus" /> {t('menu.add')}
          </Button>
        }
      />
      {error && <ErrorBox text={te(error)!} />}

      <Card className="flex flex-none flex-col gap-2 p-3 lg:gap-2.5 lg:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-baseline gap-2">
            <CardTitle className="text-sm lg:text-lg">{t('menu.categories')}</CardTitle>
            <span className="text-[11px] text-ink-muted lg:text-xs">{t('menu.dragCatHint')}</span>
          </div>
          <Button variant="secondary" size="sm" onClick={() => setCatDialog({ mode: 'new' })}>
            <Icon name="plus" size={14} /> {t('menu.addCategory')}
          </Button>
        </div>
        {cats.length === 0 ? (
          <p className="m-0 text-sm text-ink-muted">{t('menu.noCategory')}</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {cats.map((c, i) => (
              <div
                key={c.id}
                data-cat-idx={i}
                onPointerDown={(e) => {
                  if ((e.target as HTMLElement).closest('button')) return
                  e.currentTarget.setPointerCapture(e.pointerId)
                  setDragCatIdx(i)
                  setOverCatIdx(i)
                }}
                onPointerMove={(e) => {
                  if (dragCatIdx === null) return
                  const hit = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-cat-idx]')
                  if (!hit) return
                  const idx = Number(hit.dataset.catIdx)
                  if (!Number.isNaN(idx) && idx !== overCatIdx) setOverCatIdx(idx)
                }}
                onPointerUp={(e) => {
                  if (dragCatIdx === null) return
                  if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                    e.currentTarget.releasePointerCapture(e.pointerId)
                  }
                  if (overCatIdx !== null && dragCatIdx !== overCatIdx) {
                    reorderCategory(dragCatIdx, overCatIdx)
                  }
                  setDragCatIdx(null)
                  setOverCatIdx(null)
                }}
                onPointerCancel={() => {
                  setDragCatIdx(null)
                  setOverCatIdx(null)
                }}
                title={t('menu.dragCatHint')}
                className={cn(
                  'flex touch-none cursor-grab items-center gap-1 rounded-control border border-line bg-page py-0.5 pr-0.5 pl-2 transition select-none active:cursor-grabbing lg:py-1 lg:pr-1 lg:pl-2.5',
                  dragCatIdx === i && 'scale-[0.97] border-brand bg-brand-soft/40 opacity-75',
                  overCatIdx === i && dragCatIdx !== null && dragCatIdx !== i && 'ring-2 ring-brand',
                )}
              >
                <Icon name="grip" size={13} className="flex-none text-ink-muted" />
                <span className="text-xs font-bold lg:text-sm">{c.name}</span>
                <span className="mr-0.5 text-[11px] text-ink-muted lg:mr-1 lg:text-xs">{countIn(c.id)}</span>
                <IconButton label={t('menu.editName', { name: c.name })} icon="edit" onClick={() => setCatDialog({ mode: 'edit', cat: c })} />
                <IconButton label={t('menu.deleteName', { name: c.name })} icon="trash" danger onClick={() => setDel({ kind: 'cat', cat: c })} />
              </div>
            ))}
          </div>
        )}
      </Card>

      <div className="flex flex-none flex-wrap items-center gap-2">
        <label className="flex h-9 min-w-[180px] flex-1 items-center gap-2 rounded-control border border-line-strong bg-card px-3 lg:h-10 lg:px-3.5">
          <Icon name="search" size={16} className="text-ink-muted" />
          <span className="sr-only">{t('menu.search')}</span>
          <input value={q} onChange={(e) => setQ(e.target.value)} type="search" placeholder={t('menu.search')} className="h-full min-w-0 flex-1 border-0 bg-transparent text-xs outline-none lg:text-sm" />
        </label>
        <SelectField label={<span className="sr-only">{t('menu.col.category')}</span>} value={filter} onChange={(e) => setFilter(e.target.value)} className="h-9 min-w-[160px] lg:h-10 lg:min-w-[180px]">
          <option value="all">{t('menu.allCategories')}</option>
          {cats.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </SelectField>
      </div>

      <Card className="scroll-touch min-h-0 flex-1 overflow-auto p-0">
        <table className="w-full min-w-[680px] border-collapse text-xs lg:text-sm">
          <thead className="sticky top-0 z-10 bg-page">
            <tr className="border-b border-line text-left text-[11px] text-ink-muted lg:text-xs">
              <th className="px-3.5 py-2.5 font-bold lg:px-[18px] lg:py-3.5">{t('menu.col.item')}</th>
              <th className="px-3 py-2.5 font-bold lg:px-[18px] lg:py-3.5">{t('menu.col.category')}</th>
              <th className="px-3 py-2.5 text-right font-bold lg:px-[18px] lg:py-3.5">{t('menu.col.price')}</th>
              <th className="px-3 py-2.5 text-right font-bold lg:px-[18px] lg:py-3.5">{t('menu.col.online')}</th>
              <th className="px-3 py-2.5 font-bold lg:px-[18px] lg:py-3.5">{t('common.status')}</th>
              <th className="px-3.5 py-2.5 text-right font-bold lg:px-[18px] lg:py-3.5">{t('common.actions')}</th>
            </tr>
          </thead>
          <tbody>
            {visible.map((m) => (
              <tr key={m.id} className="border-t border-line-soft">
                <td className="px-3.5 py-2 lg:px-[18px] lg:py-3">
                  <span className="block font-bold">{m.name}</span>
                  {addonNames(m, shared, groups).length > 0 && <span className="text-[11px] text-ink-muted lg:text-[13px]">{t('menu.addons', { list: addonNames(m, shared, groups).join(', ') })}</span>}
                </td>
                <td className="px-3 py-2 text-ink-soft lg:px-[18px] lg:py-3">{catName(m.categoryId)}</td>
                <td className="px-3 py-2 text-right font-semibold whitespace-nowrap lg:px-[18px] lg:py-3">{formatRupiah(m.price)}</td>
                <td className="px-3 py-2 text-right whitespace-nowrap text-ink-soft lg:px-[18px] lg:py-3">{m.onlinePrice === null ? t('menu.samePrice') : formatRupiah(m.onlinePrice)}</td>
                <td className="px-3 py-1.5 lg:px-[18px] lg:py-3">
                  <button
                    type="button"
                    aria-pressed={m.available}
                    onClick={() => run(() => container().admin.updateMenuItem(m.id, { available: !m.available }))}
                    className="flex min-h-7 cursor-pointer items-center border-0 bg-transparent p-0 lg:min-h-10"
                    title={t('menu.tapToChange')}
                  >
                    <Badge tone={m.available ? 'success' : 'warning'}>{m.available ? t('menu.available') : t('menu.soldOut')}</Badge>
                  </button>
                </td>
                <td className="px-3.5 py-1.5 text-right whitespace-nowrap lg:px-[18px] lg:py-2">
                  <Button variant="secondary" size="sm" onClick={() => setItemDialog({ mode: 'edit', item: m })}>
                    {t('common.edit')}
                  </Button>{' '}
                  <Button variant="danger" size="sm" onClick={() => setDel({ kind: 'item', item: m })}>
                    {t('common.delete')}
                  </Button>
                </td>
              </tr>
            ))}
            {visible.length === 0 && (
              <tr>
                <td colSpan={6} className="px-[18px] py-8 text-center text-sm text-ink-muted">
                  {items.length ? t('menu.noMatch') : t('menu.empty')}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </Card>

      <ItemDialog target={itemDialog} cats={cats} shared={shared} groups={groups} defaultCat={filter !== 'all' ? filter : cats[0]?.id} onClose={() => setItemDialog(null)} onDone={after} />
      <CategoryDialog target={catDialog} onClose={() => setCatDialog(null)} onDone={after} />
      <Dialog
        open={!!del}
        onClose={() => setDel(null)}
        title={del?.kind === 'cat' ? t('menu.del.catTitle', { name: del.cat.name }) : t('menu.del.itemTitle', { name: del?.kind === 'item' ? del.item.name : '' })}
        description={
          del?.kind === 'cat' ? t('menu.del.catDesc') : t('menu.del.itemDesc')
        }
      >
        <div className="flex gap-2">
          <Button variant="secondary" size="lg" className="flex-1" onClick={() => setDel(null)}>
            {t('common.cancel')}
          </Button>
          <Button
            size="lg"
            className="flex-[2] bg-danger hover:bg-danger active:bg-danger"
            onClick={() => {
              const t = del
              setDel(null)
              if (t?.kind === 'cat') void run(() => container().admin.deleteCategory(t.cat.id))
              if (t?.kind === 'item') void run(() => container().admin.deleteMenuItem(t.item.id))
            }}
          >
            {t('common.delete')}
          </Button>
        </div>
      </Dialog>
    </div>
  )
}

/** Nama kategori add-on, add-on bersama (urut master) lalu add-on khusus menu. */
function addonNames(m: MenuItem, shared: SharedAddon[], groups: AddonGroup[]) {
  const gids = new Set(m.addonGroupIds ?? [])
  const ids = new Set(m.addonIds ?? [])
  return [...groups.filter((g) => gids.has(g.id)).map((g) => g.name), ...shared.filter((a) => ids.has(a.id)).map((a) => a.name), ...m.addons.map((a) => a.name)]
}

function IconButton({ label, icon, onClick, disabled, danger }: { label: string; icon: 'edit' | 'trash' | 'back'; onClick: () => void; disabled?: boolean; danger?: boolean }) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'flex size-7 cursor-pointer items-center justify-center rounded-control border-0 bg-transparent hover:bg-sunken active:bg-sunken disabled:cursor-not-allowed disabled:opacity-30 lg:size-8',
        danger ? 'text-danger' : 'text-ink-soft',
      )}
    >
      <Icon name={icon} size={15} />
    </button>
  )
}

function CategoryDialog({ target, onClose, onDone }: { target: CatTarget | null; onClose: () => void; onDone: () => void }) {
  const t = useT()
  return (
    <Dialog open={!!target} onClose={onClose} title={target?.mode === 'edit' ? t('menu.cat.editTitle') : t('menu.addCategory')}>
      {target && <CategoryForm key={target.mode === 'edit' ? target.cat.id : 'new'} target={target} onClose={onClose} onDone={onDone} />}
    </Dialog>
  )
}

function CategoryForm({ target, onClose, onDone }: { target: CatTarget; onClose: () => void; onDone: () => void }) {
  const t = useT()
  const te = useTErr()
  const [name, setName] = useState(target.mode === 'edit' ? target.cat.name : '')
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const r = categoryInputSchema.safeParse({ name, sort: target.mode === 'edit' ? target.cat.sort : 0 })
    if (!r.success) return setErr(r.error.issues[0].message)
    setBusy(true)
    try {
      const a = container().admin
      if (target.mode === 'edit') await a.updateCategory(target.cat.id, { name: r.data.name })
      else await a.createCategory(r.data)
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
      <TextField label={t('menu.cat.name')} placeholder={t('menu.cat.placeholder')} value={name} maxLength={30} onChange={(e) => setName(e.target.value)} error={te(err)} autoFocus />
      <FormButtons onClose={onClose} busy={busy} label={t('common.save')} />
    </form>
  )
}

function ItemDialog({ target, cats, shared, groups, defaultCat, onClose, onDone }: { target: ItemTarget | null; cats: Category[]; shared: SharedAddon[]; groups: AddonGroup[]; defaultCat?: string; onClose: () => void; onDone: () => void }) {
  const t = useT()
  return (
    <Dialog open={!!target} onClose={onClose} title={target?.mode === 'edit' ? t('menu.item.editTitle', { name: target.item.name }) : t('menu.add')} className="max-w-[560px]">
      {target && <ItemForm key={target.mode === 'edit' ? target.item.id : 'new'} target={target} cats={cats} shared={shared} groups={groups} defaultCat={defaultCat} onClose={onClose} onDone={onDone} />}
    </Dialog>
  )
}

function ItemForm({ target, cats, shared, groups, defaultCat, onClose, onDone }: { target: ItemTarget; cats: Category[]; shared: SharedAddon[]; groups: AddonGroup[]; defaultCat?: string; onClose: () => void; onDone: () => void }) {
  const t = useT()
  const te = useTErr()
  const init: MenuItemInput =
    target.mode === 'edit'
      ? { categoryId: target.item.categoryId, name: target.item.name, price: target.item.price, onlinePrice: target.item.onlinePrice, available: target.item.available, addons: target.item.addons, addonIds: (target.item.addonIds ?? []).filter((id) => shared.some((a) => a.id === id)), addonGroupIds: (target.item.addonGroupIds ?? []).filter((id) => groups.some((g) => g.id === id)) }
      : { categoryId: defaultCat ?? '', name: '', price: 0, onlinePrice: null, available: true, addons: [], addonIds: [], addonGroupIds: [] }
  const [v, setV] = useState<MenuItemInput>(init)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const set = <K extends keyof MenuItemInput>(k: K, val: MenuItemInput[K]) => setV((x) => ({ ...x, [k]: val }))

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const r = menuItemInputSchema.safeParse(v)
    if (!r.success) {
      setErrors(Object.fromEntries(r.error.issues.map((i) => [i.path.join('.'), i.message])))
      return
    }
    setErrors({})
    setBusy(true)
    try {
      const a = container().admin
      if (target.mode === 'edit') await a.updateMenuItem(target.item.id, r.data)
      else await a.createMenuItem(r.data)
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
      <TextField label={t('menu.item.name')} placeholder={t('menu.item.namePlaceholder')} value={v.name} maxLength={40} onChange={(e) => set('name', e.target.value)} error={te(errors.name)} />
      <div className="flex flex-wrap gap-3">
        <div className="flex-[1_1_180px]">
          <SelectField label={t('menu.col.category')} value={v.categoryId} onChange={(e) => set('categoryId', e.target.value)} error={te(errors.categoryId)}>
            <option value="" disabled>
              {t('menu.item.pickCategory')}
            </option>
            {cats.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </SelectField>
        </div>
        <div className="flex-[1_1_180px]">
          <MoneyField label={t('menu.col.price')} value={v.price} onValueChange={(n) => set('price', n)} error={te(errors.price)} />
        </div>
      </div>
      <Switch
        label={t('menu.item.onlineToggle')}
        hint={t('menu.item.onlineHint')}
        checked={v.onlinePrice !== null}
        onChange={(on) => set('onlinePrice', on ? Math.round((v.price * 1.2) / 1000) * 1000 || null : null)}
      />
      {v.onlinePrice !== null && <MoneyField label={t('menu.col.online')} value={v.onlinePrice} onValueChange={(n) => set('onlinePrice', n)} error={te(errors.onlinePrice)} />}
      <Switch label={t('menu.available')} hint={t('menu.item.availableHint')} checked={v.available} onChange={(on) => set('available', on)} />

      <div className="flex flex-col gap-2">
        <span className="text-sm font-semibold">{t('menu.item.groups')}</span>
        {groups.length === 0 ? (
          <span className="text-[13px] text-ink-muted">
            <Link to="/admin/addon" className="font-semibold text-brand">
              {t('menu.item.groupsEmpty')}
            </Link>
          </span>
        ) : (
          <>
            <div className="flex flex-wrap gap-2" role="group" aria-label={t('menu.item.groups')}>
              {groups.map((g) => {
                const on = v.addonGroupIds.includes(g.id)
                return (
                  <button
                    key={g.id}
                    type="button"
                    aria-pressed={on}
                    onClick={() => set('addonGroupIds', on ? v.addonGroupIds.filter((id) => id !== g.id) : [...v.addonGroupIds, g.id])}
                    className={cn(
                      'flex min-h-11 cursor-pointer items-center gap-1.5 rounded-control border-2 px-3 text-sm font-bold select-none',
                      on ? 'border-brand bg-brand-soft text-ink' : 'border-line bg-card text-ink-soft hover:bg-sunken active:bg-sunken',
                    )}
                  >
                    {on && <Icon name="check" size={16} />}
                    {g.name}
                    <span className="text-xs font-semibold text-ink-muted">{groupRuleText(t, g)}</span>
                  </button>
                )
              })}
            </div>
            <span className="text-[13px] text-ink-muted">{t('menu.item.groupsHint')}</span>
          </>
        )}
      </div>

      <div className="flex flex-col gap-2">
        <span className="text-sm font-semibold">{t('menu.item.shared')}</span>
        {shared.length === 0 ? (
          <span className="text-[13px] text-ink-muted">
            <Link to="/admin/addon" className="font-semibold text-brand">
              {t('menu.item.sharedEmpty')}
            </Link>
          </span>
        ) : (
          <>
            <div className="flex flex-wrap gap-2" role="group" aria-label={t('menu.item.shared')}>
              {shared.map((a) => {
                const on = v.addonIds.includes(a.id)
                return (
                  <button
                    key={a.id}
                    type="button"
                    aria-pressed={on}
                    onClick={() => set('addonIds', on ? v.addonIds.filter((id) => id !== a.id) : [...v.addonIds, a.id])}
                    className={cn(
                      'flex min-h-11 cursor-pointer items-center gap-1.5 rounded-control border-2 px-3 text-sm font-bold select-none',
                      on ? 'border-brand bg-brand-soft text-ink' : 'border-line bg-card text-ink-soft hover:bg-sunken active:bg-sunken',
                      !a.available && 'opacity-60',
                    )}
                  >
                    {on && <Icon name="check" size={16} />}
                    {a.name} · {formatRupiah(a.price)}
                  </button>
                )
              })}
            </div>
            <span className="text-[13px] text-ink-muted">{t('menu.item.sharedHint')}</span>
          </>
        )}
      </div>

      {err && <ErrorBox text={te(err)!} />}
      <FormButtons onClose={onClose} busy={busy} label={target.mode === 'edit' ? t('menu.item.saveChanges') : t('menu.add')} />
    </form>
  )
}

function FormButtons({ onClose, busy, label }: { onClose: () => void; busy: boolean; label: string }) {
  const t = useT()
  return (
    <div className="flex gap-2">
      <Button variant="secondary" size="lg" className="flex-1" onClick={onClose}>
        {t('common.cancel')}
      </Button>
      <Button type="submit" size="lg" className="flex-[2]" loading={busy}>
        {label}
      </Button>
    </div>
  )
}
