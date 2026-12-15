import { useCallback, useEffect, useMemo, useState } from 'react'
import { Badge, Button, Card, Dialog, Icon, Switch, TextField } from '../../components/ui'
import { ErrorBox } from '../auth/LoginPage'
import { ConfirmDialog, FormButtons, PageHeader, SearchBox } from './shared'
import { useSyncStore } from '../../stores/sync-store'
import { container } from '@/di/container'
import { tableInputSchema, type DiningTable, type TableInput } from '@/domain/entities/table'
import { errorMessage } from '@/core/lib/result'
import { cn } from '@/core/lib/cn'
import { useT, useTErr } from '../../i18n/useT'

type Target = { mode: 'new' } | { mode: 'edit'; table: DiningTable }

/** Master meja dine-in. Kasir memilih meja dari daftar ini saat pesanan "Makan di sini". */
export function TablesPage() {
  const t = useT()
  const te = useTErr()
  const [list, setList] = useState<DiningTable[]>([])
  const [error, setError] = useState<string | null>(null)
  const [q, setQ] = useState('')
  const [dialog, setDialog] = useState<Target | null>(null)
  const [del, setDel] = useState<DiningTable | null>(null)
  const [dragIdx, setDragIdx] = useState<number | null>(null)
  const [overIdx, setOverIdx] = useState<number | null>(null)

  const load = useCallback(() => {
    container().admin.tables().then(setList).catch((e) => setError(errorMessage(e)))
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
    return list.filter((x) => !k || x.name.toLowerCase().includes(k) || (x.area ?? '').toLowerCase().includes(k))
  }, [list, q])

  const reorderTable = (fromIdx: number, toIdx: number) => {
    if (fromIdx === toIdx || fromIdx < 0 || toIdx < 0) return
    const next = [...list]
    const [moved] = next.splice(fromIdx, 1)
    next.splice(toIdx, 0, moved)
    setList(next)
    void run(async () => {
      const admin = container().admin
      for (let idx = 0; idx < next.length; idx++) {
        await admin.updateTable(next[idx].id, { sort: idx + 1 })
      }
    })
  }

  return (
    <div className="mx-auto flex max-w-[1160px] flex-col gap-2.5 md:h-[calc(100dvh-56px-28px)] md:overflow-hidden lg:h-[calc(100dvh-64px-48px)] lg:gap-4">
      <div className="flex-none">
        <PageHeader
          title={t('tbl.title')}
          sub={`${t('tbl.sub')} ${t('tbl.dragHint')}`}
          action={
            <Button size="md" onClick={() => setDialog({ mode: 'new' })}>
              <Icon name="plus" /> {t('tbl.add')}
            </Button>
          }
        />
      </div>
      {error && <ErrorBox text={te(error)!} />}
      {list.length > 0 && (
        <div className="flex flex-none flex-wrap items-center gap-2">
          <SearchBox value={q} onChange={setQ} label={t('tbl.search')} />
          <span className="text-sm text-ink-muted">{t('tbl.count', { active: list.filter((x) => x.active).length, total: list.length })}</span>
        </div>
      )}
      <Card className="scroll-touch min-h-0 flex-1 overflow-auto p-0">
        <table className="w-full min-w-[580px] border-collapse text-xs lg:text-sm">
          <thead className="sticky top-0 z-10 bg-page">
            <tr className="border-b border-line text-left text-[11px] text-ink-muted lg:text-xs">
              <th className="px-3.5 py-2.5 font-bold lg:px-[18px] lg:py-3.5">{t('tbl.col.name')}</th>
              <th className="px-3.5 py-2.5 font-bold lg:px-[18px] lg:py-3.5">{t('tbl.col.area')}</th>
              <th className="px-3.5 py-2.5 font-bold lg:px-[18px] lg:py-3.5">{t('common.status')}</th>
              <th className="px-3.5 py-2.5 text-right font-bold lg:px-[18px] lg:py-3.5">{t('common.actions')}</th>
            </tr>
          </thead>
          <tbody>
            {visible.map((x) => {
              const i = list.indexOf(x)
              const canDrag = !q
              return (
                <tr
                  key={x.id}
                  data-table-idx={i}
                  className={cn(
                    'border-t border-line-soft transition',
                    dragIdx === i && 'bg-brand-soft/40 opacity-75',
                    overIdx === i && dragIdx !== null && dragIdx !== i && 'bg-brand-soft',
                  )}
                >
                  <td className="px-[18px] py-3 font-bold">
                    <span className="inline-flex items-center gap-2.5">
                      {canDrag && (
                        <span
                          role="button"
                          tabIndex={0}
                          aria-label={t('tbl.dragRow', { name: x.name })}
                          title={t('tbl.dragHint')}
                          onPointerDown={(e) => {
                            e.currentTarget.setPointerCapture(e.pointerId)
                            setDragIdx(i)
                            setOverIdx(i)
                          }}
                          onPointerMove={(e) => {
                            if (dragIdx === null) return
                            const hit = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-table-idx]')
                            if (!hit) return
                            const idx = Number(hit.dataset.tableIdx)
                            if (!Number.isNaN(idx) && idx !== overIdx) setOverIdx(idx)
                          }}
                          onPointerUp={(e) => {
                            if (dragIdx === null) return
                            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                              e.currentTarget.releasePointerCapture(e.pointerId)
                            }
                            if (overIdx !== null && dragIdx !== overIdx) {
                              reorderTable(dragIdx, overIdx)
                            }
                            setDragIdx(null)
                            setOverIdx(null)
                          }}
                          onPointerCancel={() => {
                            setDragIdx(null)
                            setOverIdx(null)
                          }}
                          className="inline-flex size-8 touch-none cursor-grab items-center justify-center rounded-control text-ink-muted hover:bg-sunken hover:text-ink active:cursor-grabbing"
                        >
                          <Icon name="grip" size={16} />
                        </span>
                      )}
                      <span>{x.name}</span>
                    </span>
                  </td>
                  <td className="px-[18px] py-3 text-ink-soft">{x.area ?? '—'}</td>
                  <td className="px-[18px] py-3">
                    <button
                      type="button"
                      aria-pressed={x.active}
                      onClick={() => run(() => container().admin.updateTable(x.id, { active: !x.active }))}
                      className="flex min-h-9 cursor-pointer items-center border-0 bg-transparent p-0"
                      title={t('menu.tapToChange')}
                    >
                      <Badge tone={x.active ? 'success' : 'neutral'}>{x.active ? t('tbl.active') : t('tbl.inactive')}</Badge>
                    </button>
                  </td>
                  <td className="px-[18px] py-2 text-right whitespace-nowrap">
                    <Button variant="secondary" size="sm" onClick={() => setDialog({ mode: 'edit', table: x })}>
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
                <td colSpan={4} className="px-[18px] py-8 text-center text-sm text-ink-muted">
                  {list.length ? t('tbl.noMatch') : t('tbl.empty')}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </Card>
      <Dialog open={!!dialog} onClose={() => setDialog(null)} title={dialog?.mode === 'edit' ? t('tbl.editTitle', { name: dialog.table.name }) : t('tbl.add')}>
        {dialog && <TableForm key={dialog.mode === 'edit' ? dialog.table.id : 'new'} target={dialog} onClose={() => setDialog(null)} onDone={after} />}
      </Dialog>
      <ConfirmDialog
        open={!!del}
        title={t('tbl.delTitle', { name: del?.name ?? '' })}
        description={t('tbl.delDesc')}
        confirmLabel={t('common.delete')}
        onClose={() => setDel(null)}
        onConfirm={() => del && run(() => container().admin.deleteTable(del.id))}
      />
    </div>
  )
}

function TableForm({ target, onClose, onDone }: { target: Target; onClose: () => void; onDone: () => void }) {
  const t = useT()
  const te = useTErr()
  const [v, setV] = useState<{ name: string; area: string; active: boolean }>(
    target.mode === 'edit' ? { name: target.table.name, area: target.table.area ?? '', active: target.table.active } : { name: '', area: '', active: true },
  )
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const r = tableInputSchema.safeParse(v)
    if (!r.success) return setErrors(Object.fromEntries(r.error.issues.map((i) => [String(i.path[0]), i.message])))
    setErrors({})
    setBusy(true)
    try {
      const a = container().admin
      const input: TableInput = r.data
      if (target.mode === 'edit') await a.updateTable(target.table.id, input)
      else await a.createTable(input)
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
      <TextField label={t('tbl.col.name')} placeholder={t('tbl.namePlaceholder')} value={v.name} maxLength={20} onChange={(e) => setV({ ...v, name: e.target.value })} error={te(errors.name)} autoFocus />
      <TextField label={t('tbl.areaOptional')} placeholder={t('tbl.areaPlaceholder')} value={v.area} maxLength={30} onChange={(e) => setV({ ...v, area: e.target.value })} error={te(errors.area)} />
      <Switch label={t('tbl.active')} hint={t('tbl.activeHint')} checked={v.active} onChange={(on) => setV({ ...v, active: on })} />
      {err && <ErrorBox text={te(err)!} />}
      <FormButtons onClose={onClose} busy={busy} label={t('common.save')} />
    </form>
  )
}
