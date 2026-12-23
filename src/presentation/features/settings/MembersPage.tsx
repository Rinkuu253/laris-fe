import { useCallback, useEffect, useMemo, useState } from 'react'
import { Badge, Button, Card, Dialog, Icon, InsetCard, MoneyField, Segmented, Switch, TextField } from '../../components/ui'
import { ErrorBox } from '../auth/LoginPage'
import { ConfirmDialog, FormButtons, PageHeader, SearchBox } from './shared'
import { useSyncStore } from '../../stores/sync-store'
import { container } from '@/di/container'
import {
  defaultMemberSettings,
  formatPhone,
  memberInputSchema,
  memberSettingsSchema,
  pointsFor,
  searchMembers,
  type Member,
  type MemberDetail,
  type MemberForm,
  type MemberSettings,
} from '@/domain/entities/member'
import { formatRupiah } from '@/core/lib/money'
import { errorMessage } from '@/core/lib/result'
import { useLocale, useT, useTErr } from '../../i18n/useT'

type Target = { mode: 'new' } | { mode: 'edit'; member: Member }

/** Member pelanggan. Opsional: kasir tetap bisa bertransaksi tanpa member. */
export function MembersPage() {
  const t = useT()
  const te = useTErr()
  const locale = useLocale()
  const [list, setList] = useState<Member[]>([])
  const [q, setQ] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [dialog, setDialog] = useState<Target | null>(null)
  const [detail, setDetail] = useState<Member | null>(null)
  const [del, setDel] = useState<Member | null>(null)

  const load = useCallback(() => {
    container().admin.members().then(setList).catch((e) => setError(errorMessage(e)))
  }, [])
  useEffect(load, [load])
  const visible = useMemo(() => searchMembers(list, q, 1000), [list, q])

  const after = () => {
    setError(null)
    load()
    void useSyncStore.getState().syncNow({ pull: true })
  }
  const date = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' }) : '–')

  return (
    <div className="mx-auto flex max-w-[1160px] flex-col gap-3 md:h-[calc(100dvh-56px-28px)] md:overflow-y-auto lg:h-[calc(100dvh-64px-48px)] lg:gap-4">
      <PageHeader
        title={t('mem.title')}
        sub={t('mem.sub')}
        action={
          <Button size="lg" onClick={() => setDialog({ mode: 'new' })}>
            <Icon name="plus" /> {t('mem.add')}
          </Button>
        }
      />
      {error && <ErrorBox text={te(error)!} />}
      <SettingsCard onSaved={after} />
      <div className="flex flex-none flex-wrap items-center gap-2.5">
        <SearchBox value={q} onChange={setQ} label={t('mem.search')} />
        <span className="text-xs font-semibold text-ink-muted lg:text-sm">{t('mem.count', { n: list.length })}</span>
      </div>
      <Card className="scroll-touch min-h-[260px] flex-1 overflow-auto p-0">
        <table className="w-full min-w-[680px] border-collapse text-xs md:text-[13px] lg:text-sm">
          <thead className="sticky top-0 z-10 bg-page">
            <tr className="border-b border-line text-left text-xs text-ink-muted">
              <th className="px-4 py-3 font-bold">{t('mem.col.name')}</th>
              <th className="px-3 py-3 font-bold">{t('mem.col.phone')}</th>
              <th className="px-3 py-3 text-right font-bold">{t('mem.col.points')}</th>
              <th className="px-3 py-3 text-right font-bold">{t('mem.col.visits')}</th>
              <th className="px-3 py-3 text-right font-bold">{t('mem.col.spent')}</th>
              <th className="px-3 py-3 font-bold">{t('mem.col.last')}</th>
              <th className="px-4 py-3 text-right font-bold">{t('common.actions')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line-soft">
            {visible.map((m) => (
              <tr key={m.id}>
                <td className="min-w-[150px] px-4 py-2.5">
                  <button type="button" onClick={() => setDetail(m)} className="flex min-h-9 cursor-pointer flex-col items-start justify-center border-0 bg-transparent p-0 text-left text-ink">
                    <span className="font-bold">{m.name}</span>
                    {m.note && <span className="text-[11px] text-ink-muted">{m.note}</span>}
                  </button>
                </td>
                <td className="px-3 py-2.5 whitespace-nowrap text-ink-soft">{formatPhone(m.phone)}</td>
                <td className="px-3 py-2.5 text-right font-bold text-core">{m.points.toLocaleString(locale)}</td>
                <td className="px-3 py-2.5 text-right">{m.visitCount}</td>
                <td className="px-3 py-2.5 text-right whitespace-nowrap font-semibold">{formatRupiah(m.totalSpent)}</td>
                <td className="px-3 py-2.5 whitespace-nowrap text-ink-soft">{date(m.lastVisitAt)}</td>
                <td className="px-4 py-2 text-right whitespace-nowrap">
                  <Button variant="secondary" size="sm" onClick={() => setDetail(m)}>
                    {t('mem.history')}
                  </Button>{' '}
                  <Button variant="secondary" size="sm" onClick={() => setDialog({ mode: 'edit', member: m })}>
                    {t('common.edit')}
                  </Button>{' '}
                  <Button variant="danger" size="sm" onClick={() => setDel(m)}>
                    {t('common.delete')}
                  </Button>
                </td>
              </tr>
            ))}
            {visible.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-sm text-ink-muted">
                  {list.length ? t('mem.notFound') : t('mem.empty')}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </Card>
      <InsetCard className="hidden flex-none flex-col gap-0.5 text-xs lg:flex lg:text-sm">
        <strong>{t('mem.rulesTitle')}</strong>
        <span className="text-ink-soft">{t('mem.rules')}</span>
      </InsetCard>

      <Dialog open={!!dialog} onClose={() => setDialog(null)} title={dialog?.mode === 'edit' ? t('mem.editTitle', { name: dialog.member.name }) : t('mem.add')}>
        {dialog && <MemberFormView key={dialog.mode === 'edit' ? dialog.member.id : 'new'} target={dialog} onClose={() => setDialog(null)} onDone={after} />}
      </Dialog>
      <Dialog open={!!detail} onClose={() => setDetail(null)} title={detail?.name ?? ''} description={detail ? formatPhone(detail.phone) : undefined} className="max-w-[560px]">
        {detail && <DetailView key={detail.id} id={detail.id} date={date} />}
      </Dialog>
      <ConfirmDialog
        open={!!del}
        title={t('mem.delTitle', { name: del?.name ?? '' })}
        description={t('mem.delDesc')}
        confirmLabel={t('common.delete')}
        onClose={() => setDel(null)}
        onConfirm={async () => {
          if (!del) return
          try {
            await container().admin.deleteMember(del.id)
            after()
          } catch (e) {
            setError(errorMessage(e))
          }
        }}
      />
    </div>
  )
}

function SettingsCard({ onSaved }: { onSaved: () => void }) {
  const t = useT()
  const te = useTErr()
  const [s, setS] = useState<MemberSettings>(defaultMemberSettings)
  const [saved, setSaved] = useState<MemberSettings | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    container()
      .admin.memberSettings()
      .then((x) => {
        setS(x)
        setSaved(x)
      })
      .catch((e) => setErr(errorMessage(e)))
  }, [])

  const dirty = saved !== null && (['pointsOn', 'earnMode', 'pointsPerAmount', 'earnPoints', 'redeemOn', 'pointValue'] as const).some((k) => saved[k] !== s[k])
  // Mematikan poin yang sebelumnya menyala: jelaskan dulu bahwa poin dibekukan.
  const [confirmOff, setConfirmOff] = useState(false)
  const save = async () => {
    const r = memberSettingsSchema.safeParse(s)
    if (!r.success) return setErr(r.error.issues[0].message)
    setBusy(true)
    try {
      const x = await container().admin.saveMemberSettings(r.data)
      setSaved(x)
      setErr(null)
      onSaved()
    } catch (e) {
      setErr(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card className="flex flex-none flex-col gap-2.5 p-3.5 lg:gap-3 lg:p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          <Switch label={t('mem.pointsOn')} hint={t('mem.pointsOnHint')} checked={s.pointsOn} onChange={(pointsOn) => setS({ ...s, pointsOn })} />
        </div>
        <Button size="md" disabled={!dirty} loading={busy} onClick={() => (saved?.pointsOn && !s.pointsOn ? setConfirmOff(true) : void save())}>
          {t('common.save')}
        </Button>
      </div>
      {s.pointsOn && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line-soft pt-2.5">
          <div className="flex min-w-0 flex-col gap-1.5">
            <span className="text-[15px] font-semibold">{t('mem.earnMode')}</span>
            <Segmented
              size="sm"
              label={t('mem.earnMode')}
              value={s.earnMode}
              onChange={(earnMode) => setS({ ...s, earnMode })}
              options={[
                { value: 'amount', label: t('mem.earnAmount') },
                { value: 'item', label: t('mem.earnItem') },
              ]}
            />
          </div>
          {s.earnMode === 'amount' ? (
            <div className="flex flex-wrap items-end gap-2.5">
              <div className="w-48 lg:w-56">
                <MoneyField label={t('mem.perPoint')} value={s.pointsPerAmount} onValueChange={(n) => setS({ ...s, pointsPerAmount: n })} />
              </div>
              <TextField
                wrapperClassName="w-28"
                label={t('mem.earnPoints')}
                inputMode="numeric"
                value={s.earnPoints ? String(s.earnPoints) : ''}
                maxLength={4}
                onChange={(e) => setS({ ...s, earnPoints: Number(e.target.value.replace(/\D/g, '')) || 0 })}
              />
              <span className="hidden pb-2.5 text-xs text-ink-muted xl:inline">{t('mem.perPointExample', { amount: formatRupiah(50_000), n: pointsFor(50_000, 1, s).toLocaleString('id-ID') })}</span>
            </div>
          ) : (
            <span className="text-[13px] text-ink-muted">{t('mem.earnItemHint')}{s.redeemOn && ` ${t('mem.earnItemValue', { amount: formatRupiah(s.pointValue * 3) })}`}</span>
          )}
        </div>
      )}
      {s.pointsOn && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line-soft pt-2.5">
          <div className="min-w-0 flex-1">
            <Switch label={t('mem.redeemOn')} hint={t('mem.redeemOnHint')} checked={s.redeemOn} onChange={(redeemOn) => setS({ ...s, redeemOn })} />
          </div>
          {s.redeemOn && (
            <div className="flex flex-wrap items-end gap-2.5">
              <div className="w-48 lg:w-56">
                <MoneyField label={t('mem.pointValue')} value={s.pointValue} onValueChange={(n) => setS({ ...s, pointValue: n })} />
              </div>
              <span className="hidden pb-2.5 text-xs text-ink-muted xl:inline">{t('mem.pointValueExample', { n: '1.000', amount: formatRupiah(s.pointValue * 1000) })}</span>
            </div>
          )}
        </div>
      )}
      {saved && !saved.pointsOn && !s.pointsOn && (
        <p className="m-0 rounded-control bg-warning-soft px-3 py-2 text-[13px] font-semibold text-ink" role="status">
          {t('mem.frozen')}
        </p>
      )}
      {err && <ErrorBox text={te(err)!} />}
      <ConfirmDialog
        open={confirmOff}
        title={t('mem.offTitle')}
        description={t('mem.offDesc')}
        confirmLabel={t('mem.offConfirm')}
        onClose={() => setConfirmOff(false)}
        onConfirm={() => void save()}
      />
    </Card>
  )
}

function DetailView({ id, date }: { id: string; date: (iso: string | null) => string }) {
  const t = useT()
  const te = useTErr()
  const locale = useLocale()
  const [d, setD] = useState<MemberDetail | null>(null)
  const [err, setErr] = useState<string | null>(null)
  useEffect(() => {
    container().admin.memberDetail(id).then(setD).catch((e) => setErr(errorMessage(e)))
  }, [id])

  if (err) return <ErrorBox text={te(err)!} />
  if (!d) return <p className="m-0 text-sm text-ink-muted">{t('common.loading')}</p>
  const m = d.member
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-3 gap-2">
        <Stat label={t('mem.col.points')} value={m.points.toLocaleString(locale)} />
        <Stat label={t('mem.col.visits')} value={String(m.visitCount)} />
        <Stat label={t('mem.col.spent')} value={formatRupiah(m.totalSpent)} />
      </div>
      <div className="flex flex-col gap-1 text-sm text-ink-soft">
        <span>{t('mem.joined', { date: date(m.joinedAt) })}</span>
        {m.email && <span>{m.email}</span>}
        {m.birthDate && <span>{t('mem.birthday', { date: date(m.birthDate) })}</span>}
        {m.note && <span>{m.note}</span>}
      </div>
      <div className="flex flex-col">
        <span className="pb-2 text-sm font-bold">{t('mem.recent')}</span>
        {d.orders.length === 0 && <p className="m-0 text-sm text-ink-muted">{t('mem.noOrders')}</p>}
        {d.orders.map((o) => (
          <div key={o.id} className="flex items-center justify-between gap-3 border-t border-line-soft py-2.5 text-sm">
            <div className="flex min-w-0 flex-col">
              <span className="font-semibold">
                {o.number} {o.voided && <Badge tone="danger">{t('mem.voided')}</Badge>}
              </span>
              <span className="text-[13px] text-ink-muted">
                {new Date(o.paidAt).toLocaleString(locale, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} · {t('mem.items', { n: o.itemCount })}
              </span>
            </div>
            <div className="flex flex-col items-end">
              <span className={o.voided ? 'font-semibold text-ink-muted line-through' : 'font-semibold'}>{formatRupiah(o.total)}</span>
              {o.pointsEarned > 0 && <span className="text-[13px] text-success">+{o.pointsEarned} {t('mem.pointsUnit')}</span>}
              {o.pointsRedeemed > 0 && <span className="text-[13px] text-core">−{o.pointsRedeemed} {t('mem.pointsUnit')}</span>}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <InsetCard className="flex flex-col gap-0.5 px-3 py-2.5">
      <span className="text-[12px] text-ink-muted">{label}</span>
      <span className="text-base font-extrabold">{value}</span>
    </InsetCard>
  )
}

function MemberFormView({ target, onClose, onDone }: { target: Target; onClose: () => void; onDone: () => void }) {
  const t = useT()
  const te = useTErr()
  const start = target.mode === 'edit' ? target.member : null
  const [v, setV] = useState<Required<{ [K in keyof MemberForm]: string }>>({
    name: start?.name ?? '',
    phone: start?.phone ?? '',
    email: start?.email ?? '',
    birthDate: start?.birthDate ?? '',
    note: start?.note ?? '',
  })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const r = memberInputSchema.safeParse(v)
    if (!r.success) return setErrors(Object.fromEntries(r.error.issues.map((i) => [String(i.path[0]), i.message])))
    setErrors({})
    setBusy(true)
    try {
      const a = container().admin
      if (target.mode === 'edit') await a.updateMember(target.member.id, r.data)
      else await a.createMember(r.data)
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
      <TextField label={t('mem.name')} value={v.name} maxLength={60} onChange={(e) => setV({ ...v, name: e.target.value })} error={te(errors.name)} autoFocus />
      <TextField label={t('mem.phone')} inputMode="tel" type="tel" placeholder="0812-3456-7890" value={v.phone} maxLength={20} onChange={(e) => setV({ ...v, phone: e.target.value })} error={te(errors.phone)} />
      <div className="flex flex-wrap gap-3">
        <TextField wrapperClassName="flex-[2_1_200px]" label={t('mem.email')} type="email" value={v.email} maxLength={120} onChange={(e) => setV({ ...v, email: e.target.value })} error={te(errors.email)} />
        <TextField wrapperClassName="flex-[1_1_150px]" label={t('mem.birthDate')} type="date" value={v.birthDate} onChange={(e) => setV({ ...v, birthDate: e.target.value })} error={te(errors.birthDate)} />
      </div>
      <TextField label={t('mem.note')} placeholder={t('mem.notePlaceholder')} value={v.note} maxLength={200} onChange={(e) => setV({ ...v, note: e.target.value })} error={te(errors.note)} />
      {err && <ErrorBox text={te(err)!} />}
      <FormButtons onClose={onClose} busy={busy} label={t('common.save')} />
    </form>
  )
}
