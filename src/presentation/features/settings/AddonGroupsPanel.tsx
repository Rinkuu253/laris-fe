import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Badge, Button, Card, Dialog, Icon, MoneyField, Segmented, Switch, TextField } from '../../components/ui'
import { ErrorBox } from '../auth/LoginPage'
import { ConfirmDialog, FormButtons, MenuPicker, MoveButton, PageHeader } from './shared'
import { groupRuleText } from './addon-group-text'
import { useSyncStore } from '../../stores/sync-store'
import { container } from '@/di/container'
import { addonGroupInputSchema, type AddonGroup, type AddonGroupInput, type MenuItem } from '@/domain/entities/menu'
import { uuidv7 } from '@/core/lib/id'
import { formatRupiah } from '@/core/lib/money'
import { errorMessage } from '@/core/lib/result'
import { useT, useTErr } from '../../i18n/useT'

type Target = { mode: 'new' } | { mode: 'edit'; group: AddonGroup }

const usersOf = (menu: MenuItem[], id: string) => menu.filter((m) => (m.addonGroupIds ?? []).includes(id))

/** Kategori add-on: aturan wajib/opsional, pilih satu/lebih dari satu, dan harga tiap pilihan. */
export function AddonGroupsPanel({ tabs }: { tabs: ReactNode }) {
  const t = useT()
  const te = useTErr()
  const [list, setList] = useState<AddonGroup[]>([])
  const [menu, setMenu] = useState<MenuItem[]>([])
  const [error, setError] = useState<string | null>(null)
  const [dialog, setDialog] = useState<Target | null>(null)
  const [del, setDel] = useState<AddonGroup | null>(null)

  const load = useCallback(() => {
    const a = container().admin
    Promise.all([a.addonGroups(), a.menuItems()])
      .then(([g, m]) => {
        setList(g)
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

  const move = (i: number, j: number) =>
    run(async () => {
      const order = [...list]
      ;[order[i], order[j]] = [order[j], order[i]]
      const admin = container().admin
      // Berurutan: akun lokal menyimpan seluruh daftar sekaligus.
      for (const [k, g] of order.entries()) if (g.sort !== k + 1) await admin.updateAddonGroup(g.id, { sort: k + 1 })
    })

  return (
    <div className="mx-auto flex max-w-[1160px] flex-col gap-3 md:h-[calc(100dvh-56px-28px)] md:overflow-hidden lg:h-[calc(100dvh-64px-48px)] lg:gap-4">
      <PageHeader
        title={t('grp.tab')}
        sub={t('grp.sub')}
        action={
          <Button size="lg" onClick={() => setDialog({ mode: 'new' })}>
            <Icon name="plus" /> {t('grp.add')}
          </Button>
        }
      />
      {error && <ErrorBox text={te(error)!} />}
      <div className="flex flex-none">{tabs}</div>
      <Card className="scroll-touch min-h-0 flex-1 overflow-auto p-0">
        <table className="w-full min-w-[720px] border-collapse text-xs md:text-[13px] lg:text-sm">
          <thead className="sticky top-0 z-10 bg-page">
            <tr className="border-b border-line text-left text-xs text-ink-muted">
              <th className="px-4 py-3 font-bold">{t('grp.col.name')}</th>
              <th className="px-3.5 py-3 font-bold">{t('grp.col.rule')}</th>
              <th className="px-3.5 py-3 font-bold">{t('grp.col.options')}</th>
              <th className="px-3.5 py-3 font-bold">{t('add.col.usedBy')}</th>
              <th className="px-4 py-3 text-right font-bold">{t('common.actions')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line-soft">
            {list.map((g, i) => {
              const users = usersOf(menu, g.id)
              return (
                <tr key={g.id}>
                  <td className="px-4 py-2.5 font-bold">{g.name}</td>
                  <td className="px-3.5 py-2.5 whitespace-nowrap">
                    <Badge tone={g.required ? 'brand' : 'neutral'}>{groupRuleText(t, g)}</Badge>
                  </td>
                  <td className="max-w-[280px] px-3.5 py-2.5 text-[12px] text-ink-soft">
                    {g.options.map((o) => `${o.name} (${o.price ? formatRupiah(o.price) : t('grp.free')}${o.available ? '' : `, ${t('menu.soldOut')}`})`).join(', ')}
                  </td>
                  <td className="max-w-[220px] px-3.5 py-2.5 text-ink-soft">
                    {users.length ? (
                      <>
                        <span className="block font-semibold text-ink">{t('add.usedCount', { count: users.length })}</span>
                        <span className="block truncate text-[12px]">{users.map((m) => m.name).join(', ')}</span>
                      </>
                    ) : (
                      <span className="text-[12px] text-ink-muted">{t('add.unused')}</span>
                    )}
                  </td>
                  <td className="px-4 py-2 text-right whitespace-nowrap">
                    <MoveButton label={t('add.moveUp', { name: g.name })} up disabled={i === 0} onClick={() => move(i, i - 1)} />
                    <MoveButton label={t('add.moveDown', { name: g.name })} disabled={i === list.length - 1} onClick={() => move(i, i + 1)} />{' '}
                    <Button variant="secondary" size="sm" onClick={() => setDialog({ mode: 'edit', group: g })}>
                      {t('common.edit')}
                    </Button>{' '}
                    <Button variant="danger" size="sm" onClick={() => setDel(g)}>
                      {t('common.delete')}
                    </Button>
                  </td>
                </tr>
              )
            })}
            {list.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-sm text-ink-muted">
                  {t('grp.empty')}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </Card>
      <Dialog open={!!dialog} onClose={() => setDialog(null)} title={dialog?.mode === 'edit' ? t('add.editTitle', { name: dialog.group.name }) : t('grp.add')} className="max-w-[620px]">
        {dialog && <GroupForm key={dialog.mode === 'edit' ? dialog.group.id : 'new'} target={dialog} menu={menu} onClose={() => setDialog(null)} onDone={after} />}
      </Dialog>
      <ConfirmDialog
        open={!!del}
        title={t('add.delTitle', { name: del?.name ?? '' })}
        description={t('grp.delDesc')}
        confirmLabel={t('common.delete')}
        onClose={() => setDel(null)}
        onConfirm={() =>
          del &&
          run(async () => {
            const admin = container().admin
            // Lepas dari menu dulu supaya daftar kategori di menu tetap bersih.
            for (const m of usersOf(menu, del.id)) await admin.updateMenuItem(m.id, { addonGroupIds: m.addonGroupIds.filter((id) => id !== del.id) })
            await admin.deleteAddonGroup(del.id)
          })
        }
      />
    </div>
  )
}

/** `key` hanya untuk React; `id` ada bila pilihan sudah tersimpan. */
type OptionRow = AddonGroupInput['options'][number] & { key: string }
const emptyOption = (): OptionRow => ({ key: uuidv7(), name: '', price: 0, available: true })

function GroupForm({ target, menu, onClose, onDone }: { target: Target; menu: MenuItem[]; onClose: () => void; onDone: () => void }) {
  const t = useT()
  const te = useTErr()
  const init = target.mode === 'edit' ? target.group : null
  const [name, setName] = useState(init?.name ?? '')
  const [required, setRequired] = useState(init?.required ?? false)
  const [multiple, setMultiple] = useState(init?.multiple ?? false)
  const [limited, setLimited] = useState(init?.maxSelect != null)
  const [max, setMax] = useState(String(init?.maxSelect ?? 2))
  const [options, setOptions] = useState<OptionRow[]>(init ? init.options.map((o) => ({ ...o, key: o.id })) : [emptyOption(), emptyOption()])
  const [picked, setPicked] = useState<Set<string>>(new Set(init ? usersOf(menu, init.id).map((m) => m.id) : []))
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const formRef = useRef<HTMLFormElement>(null)
  // Formulirnya panjang: bawa pemilik ke isian pertama yang salah.
  useEffect(() => {
    if (Object.keys(errors).length) formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
  }, [errors])
  const setOption = (key: string, patch: Partial<OptionRow>) => setOptions((xs) => xs.map((o) => (o.key === key ? { ...o, ...patch } : o)))

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const r = addonGroupInputSchema.safeParse({ name, required, multiple, maxSelect: multiple && limited ? parseInt(max || '0', 10) : null, options })
    if (!r.success) return setErrors(Object.fromEntries(r.error.issues.map((i) => [i.path.join('.'), i.message])))
    setErrors({})
    setErr(null)
    setBusy(true)
    try {
      const a = container().admin
      const saved = init ? await a.updateAddonGroup(init.id, r.data) : await a.createAddonGroup(r.data)
      // Pasang/lepas di menu yang berubah saja.
      for (const m of menu) {
        const ids = m.addonGroupIds ?? []
        const on = picked.has(m.id)
        if (ids.includes(saved.id) === on) continue
        await a.updateMenuItem(m.id, { addonGroupIds: on ? [...ids, saved.id] : ids.filter((id) => id !== saved.id) })
      }
      onDone()
      onClose()
    } catch (x) {
      setErr(errorMessage(x))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form ref={formRef} onSubmit={submit} className="flex flex-col gap-4" noValidate>
      <TextField label={t('grp.name')} placeholder={t('grp.namePlaceholder')} value={name} maxLength={30} onChange={(e) => setName(e.target.value)} error={te(errors.name)} autoFocus />
      <Switch label={t('grp.required')} hint={t('grp.requiredHint')} checked={required} onChange={setRequired} />
      <div className="flex flex-col gap-2">
        <span className="text-sm font-semibold">{t('grp.howMany')}</span>
        <Segmented
          block
          label={t('grp.howMany')}
          value={multiple ? 'multiple' : 'single'}
          onChange={(v) => setMultiple(v === 'multiple')}
          options={[
            { value: 'single', label: t('grp.single') },
            { value: 'multiple', label: t('grp.multiple') },
          ]}
        />
        {multiple && (
          <>
            <Switch label={t('grp.limit')} hint={t('grp.limitHint')} checked={limited} onChange={setLimited} />
            {limited && (
              <TextField
                label={t('grp.max')}
                inputMode="numeric"
                value={max}
                maxLength={2}
                onChange={(e) => setMax(e.target.value.replace(/\D/g, ''))}
                error={te(errors.maxSelect)}
                wrapperClassName="max-w-[180px]"
              />
            )}
          </>
        )}
      </div>

      <div className="flex flex-col gap-2">
        <span className="text-sm font-semibold">{t('grp.options')}</span>
        <span className="text-[13px] text-ink-muted">{t('grp.optionsHint')}</span>
        {options.map((o, i) => (
          <div key={o.key} className="flex flex-wrap items-start gap-2 border-b border-line-soft pb-2 last:border-b-0">
            <TextField
              wrapperClassName="min-w-0 flex-[2_1_170px]"
              label={t('grp.optionName', { n: i + 1 })}
              placeholder={t('grp.optionPlaceholder')}
              value={o.name}
              maxLength={30}
              onChange={(e) => setOption(o.key, { name: e.target.value })}
              error={te(errors[`options.${i}.name`])}
            />
            <div className="min-w-0 flex-[1_1_120px]">
              <MoneyField label={t('grp.optionPrice', { n: i + 1 })} value={o.price} placeholder="0" onValueChange={(n) => setOption(o.key, { price: n })} />
            </div>
            <div className="flex items-center gap-1 self-end">
              <button
                type="button"
                aria-label={t('grp.optionAvailable', { n: i + 1 })}
                aria-pressed={o.available}
                title={t('menu.tapToChange')}
                onClick={() => setOption(o.key, { available: !o.available })}
                className="flex h-11 min-w-[76px] cursor-pointer items-center justify-center border-0 bg-transparent p-0"
              >
                <Badge tone={o.available ? 'success' : 'warning'}>{o.available ? t('menu.available') : t('menu.soldOut')}</Badge>
              </button>
              <button
                type="button"
                aria-label={t('grp.optionRemove', { n: i + 1 })}
                disabled={options.length === 1}
                onClick={() => setOptions((xs) => xs.filter((x) => x.key !== o.key))}
                className="flex size-11 cursor-pointer items-center justify-center rounded-control border-0 bg-transparent text-danger hover:bg-sunken disabled:cursor-not-allowed disabled:opacity-30"
              >
                <Icon name="trash" size={18} />
              </button>
            </div>
          </div>
        ))}
        {errors.options && <span className="text-[13px] font-semibold text-danger">{te(errors.options)}</span>}
        <Button variant="secondary" size="sm" className="self-start" disabled={options.length >= 50} onClick={() => setOptions((xs) => [...xs, emptyOption()])}>
          <Icon name="plus" size={16} /> {t('grp.optionAdd')}
        </Button>
      </div>

      <MenuPicker menu={menu} picked={picked} onChange={setPicked} hint={t('grp.menusHint')} />
      {err && <ErrorBox text={te(err)!} />}
      <FormButtons onClose={onClose} busy={busy} label={t('common.save')} />
    </form>
  )
}
