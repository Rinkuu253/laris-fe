import { useCallback, useEffect, useState } from 'react'
import { Badge, Button, Card, Dialog, Icon, InsetCard, MoneyField, Segmented, Switch, TextField } from '../../components/ui'
import { ErrorBox } from '../auth/LoginPage'
import { ConfirmDialog, FormButtons, PageHeader } from './shared'
import { useSyncStore } from '../../stores/sync-store'
import { container } from '@/di/container'
import { discountInputSchema, discountValueLabel, type Discount, type DiscountInput, type DiscountKind, type DiscountScope } from '@/domain/entities/discount'
import { formatRupiah } from '@/core/lib/money'
import { errorMessage } from '@/core/lib/result'
import { useT, useTErr } from '../../i18n/useT'

type Target = { mode: 'new' } | { mode: 'edit'; discount: Discount }

/** Master diskon yang bisa dipilih kasir (per item atau seluruh pesanan). */
export function DiscountsPage() {
  const t = useT()
  const te = useTErr()
  const [list, setList] = useState<Discount[]>([])
  const [error, setError] = useState<string | null>(null)
  const [dialog, setDialog] = useState<Target | null>(null)
  const [del, setDel] = useState<Discount | null>(null)

  const load = useCallback(() => {
    container().admin.discounts().then(setList).catch((e) => setError(errorMessage(e)))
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

  return (
    <div className="mx-auto flex max-w-[1160px] flex-col gap-3 md:h-[calc(100dvh-56px-28px)] md:overflow-hidden lg:h-[calc(100dvh-64px-48px)] lg:gap-4">
      <PageHeader
        title={t('disc.title')}
        sub={t('disc.sub')}
        action={
          <Button size="lg" onClick={() => setDialog({ mode: 'new' })}>
            <Icon name="plus" /> {t('disc.add')}
          </Button>
        }
      />
      {error && <ErrorBox text={te(error)!} />}
      <Card className="scroll-touch min-h-0 flex-1 overflow-auto p-0">
        <table className="w-full min-w-[600px] border-collapse text-xs md:text-[13px] lg:text-sm">
          <thead className="sticky top-0 z-10 bg-page">
            <tr className="border-b border-line text-left text-xs text-ink-muted">
              <th className="px-4 py-3 font-bold">{t('disc.col.name')}</th>
              <th className="px-3.5 py-3 font-bold">{t('disc.col.value')}</th>
              <th className="px-3.5 py-3 font-bold">{t('disc.col.scope')}</th>
              <th className="px-3.5 py-3 font-bold">{t('common.status')}</th>
              <th className="px-4 py-3 text-right font-bold">{t('common.actions')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line-soft">
            {list.map((d) => (
              <tr key={d.id}>
                <td className="px-4 py-2.5 font-bold">
                  {d.name} {d.membersOnly && <Badge tone="brand">{t('disc.memberBadge')}</Badge>}
                </td>
                <td className="px-3.5 py-2.5 whitespace-nowrap">
                  <span className="font-semibold">{discountValueLabel(d, formatRupiah)}</span>
                  {d.kind === 'percent' && d.maxAmount !== null && <span className="text-[12px] text-ink-muted"> · {t('disc.maxLabel', { amount: formatRupiah(d.maxAmount) })}</span>}
                </td>
                <td className="px-3.5 py-2.5 text-ink-soft">{d.scope === 'order' ? t('disc.scope.order') : t('disc.scope.item')}</td>
                <td className="px-3.5 py-2">
                  <button
                    type="button"
                    aria-pressed={d.active}
                    onClick={() => run(() => container().admin.updateDiscount(d.id, { active: !d.active }))}
                    className="flex min-h-9 cursor-pointer items-center border-0 bg-transparent p-0"
                    title={t('menu.tapToChange')}
                  >
                    <Badge tone={d.active ? 'success' : 'neutral'}>{d.active ? t('disc.active') : t('disc.inactive')}</Badge>
                  </button>
                </td>
                <td className="px-4 py-2 text-right whitespace-nowrap">
                  <Button variant="secondary" size="sm" onClick={() => setDialog({ mode: 'edit', discount: d })}>
                    {t('common.edit')}
                  </Button>{' '}
                  <Button variant="danger" size="sm" onClick={() => setDel(d)}>
                    {t('common.delete')}
                  </Button>
                </td>
              </tr>
            ))}
            {list.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-sm text-ink-muted">
                  {t('disc.empty')}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </Card>
      <InsetCard className="flex flex-col gap-1 text-sm">
        <strong>{t('disc.rulesTitle')}</strong>
        <span className="text-ink-soft">{t('disc.rules')}</span>
      </InsetCard>
      <Dialog open={!!dialog} onClose={() => setDialog(null)} title={dialog?.mode === 'edit' ? t('disc.editTitle', { name: dialog.discount.name }) : t('disc.add')}>
        {dialog && <DiscountForm key={dialog.mode === 'edit' ? dialog.discount.id : 'new'} target={dialog} onClose={() => setDialog(null)} onDone={after} />}
      </Dialog>
      <ConfirmDialog
        open={!!del}
        title={t('disc.delTitle', { name: del?.name ?? '' })}
        description={t('disc.delDesc')}
        confirmLabel={t('common.delete')}
        onClose={() => setDel(null)}
        onConfirm={() => del && run(() => container().admin.deleteDiscount(del.id))}
      />
    </div>
  )
}

function DiscountForm({ target, onClose, onDone }: { target: Target; onClose: () => void; onDone: () => void }) {
  const t = useT()
  const te = useTErr()
  const [v, setV] = useState<DiscountInput>(
    target.mode === 'edit'
      ? { name: target.discount.name, kind: target.discount.kind, value: target.discount.value, scope: target.discount.scope, maxAmount: target.discount.maxAmount, membersOnly: target.discount.membersOnly, active: target.discount.active }
      : { name: '', kind: 'percent', value: 10, scope: 'order', maxAmount: null, membersOnly: false, active: true },
  )
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const r = discountInputSchema.safeParse({ ...v, maxAmount: v.kind === 'percent' ? v.maxAmount : null })
    if (!r.success) return setErrors(Object.fromEntries(r.error.issues.map((i) => [String(i.path[0]), i.message])))
    setErrors({})
    setBusy(true)
    try {
      const a = container().admin
      if (target.mode === 'edit') await a.updateDiscount(target.discount.id, r.data)
      else await a.createDiscount(r.data)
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
      <TextField label={t('disc.name')} placeholder={t('disc.namePlaceholder')} value={v.name} maxLength={40} onChange={(e) => setV({ ...v, name: e.target.value })} error={te(errors.name)} autoFocus />
      <div className="flex flex-col gap-1.5">
        <span className="text-sm font-semibold" aria-hidden="true">{t('disc.col.scope')}</span>
        <Segmented<DiscountScope>
          block
          label={t('disc.col.scope')}
          value={v.scope}
          options={[
            { value: 'order', label: t('disc.scope.order') },
            { value: 'item', label: t('disc.scope.item') },
          ]}
          onChange={(scope) => setV({ ...v, scope })}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <span className="text-sm font-semibold" aria-hidden="true">{t('disc.kind')}</span>
        <Segmented<DiscountKind>
          block
          label={t('disc.kind')}
          value={v.kind}
          options={[
            { value: 'percent', label: t('disc.kind.percent') },
            { value: 'amount', label: t('disc.kind.amount') },
          ]}
          onChange={(kind) => setV({ ...v, kind, value: kind === v.kind ? v.value : kind === 'percent' ? 10 : 5000 })}
        />
      </div>
      {v.kind === 'percent' ? (
        <TextField
          wrapperClassName="w-44"
          label={`${t('disc.percent')} (%)`}
          inputMode="numeric"
          value={String(v.value || '')}
          onChange={(e) => setV({ ...v, value: Math.min(100, parseInt(e.target.value.replace(/\D/g, ''), 10) || 0) })}
          error={te(errors.value)}
        />
      ) : (
        <MoneyField label={t('disc.amount')} value={v.value} onValueChange={(n) => setV({ ...v, value: n })} error={te(errors.value)} />
      )}
      {v.kind === 'percent' && (
        <>
          <Switch label={t('disc.max')} hint={t('disc.maxHint')} checked={v.maxAmount !== null} onChange={(on) => setV({ ...v, maxAmount: on ? 25000 : null })} />
          {v.maxAmount !== null && <MoneyField label={t('disc.maxField')} value={v.maxAmount} onValueChange={(n) => setV({ ...v, maxAmount: n })} error={te(errors.maxAmount)} />}
        </>
      )}
      <Switch label={t('disc.membersOnly')} hint={t('disc.membersOnlyHint')} checked={v.membersOnly} onChange={(on) => setV({ ...v, membersOnly: on })} />
      <Switch label={t('disc.active')} hint={t('disc.activeHint')} checked={v.active} onChange={(on) => setV({ ...v, active: on })} />
      {err && <ErrorBox text={te(err)!} />}
      <FormButtons onClose={onClose} busy={busy} label={t('common.save')} />
    </form>
  )
}
