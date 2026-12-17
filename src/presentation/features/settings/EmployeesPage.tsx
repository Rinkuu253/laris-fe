import { useCallback, useEffect, useMemo, useState } from 'react'
import { Badge, Button, Card, Dialog, InsetCard, Segmented, SelectField, TextField } from '../../components/ui'
import { FormButtons, PageHeader, SearchBox } from './shared'
import { ErrorBox } from '../auth/LoginPage'
import { useZodForm } from '../../hooks/useZodForm'
import { container } from '@/di/container'
import { employeeInputSchema, employeeProfileSchema, pinSchema, type Employee } from '@/domain/entities/employee'
import { errorMessage } from '@/core/lib/result'
import { useSyncStore } from '../../stores/sync-store'
import { useLocale, useT, useTErr } from '../../i18n/useT'
import { MAX_ACTIVE_EMPLOYEES, type EmployeeSession } from '@/domain/entities/employee-session'

/** Karyawan dan PIN 6 digit. Perubahan sampai ke perangkat saat sinkron berikutnya. */
export function EmployeesPage() {
  const t = useT()
  const te = useTErr()
  const locale = useLocale()
  const [list, setList] = useState<Employee[]>([])
  /** Sesi karyawan aktif per karyawan (mode server saja). */
  const [sessions, setSessions] = useState<Record<string, EmployeeSession>>({})
  const [error, setError] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const [resetFor, setResetFor] = useState<Employee | null>(null)
  const [editFor, setEditFor] = useState<Employee | null>(null)
  const [q, setQ] = useState('')
  const [status, setStatus] = useState<'all' | 'active' | 'inactive'>('active')
  const visible = useMemo(() => {
    const k = q.trim().toLowerCase()
    return list.filter((e) => (status === 'all' || e.active === (status === 'active')) && (!k || e.name.toLowerCase().includes(k)))
  }, [list, q, status])

  const load = useCallback(() => {
    container().admin.employees().then(setList).catch((e) => setError(errorMessage(e)))
    container()
      .employeeSessions?.listActive()
      .then((l) => setSessions(Object.fromEntries(l.map((s) => [s.employeeId, s]))))
      .catch(() => setSessions({}))
  }, [])
  const activeCount = list.filter((e) => e.active).length
  const full = activeCount >= MAX_ACTIVE_EMPLOYEES
  const kick = async (s: EmployeeSession) => {
    try {
      await container().employeeSessions?.endByOwner(s.id)
      load()
    } catch (err) {
      setError(errorMessage(err))
    }
  }
  const fmtTime = (iso: string) => new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short' }).format(new Date(iso))
  useEffect(load, [load])

  const after = () => {
    load()
    void useSyncStore.getState().syncNow({ pull: true })
  }

  const toggle = async (e: Employee) => {
    try {
      await container().admin.updateEmployee(e.id, { active: !e.active })
      after()
    } catch (err) {
      setError(errorMessage(err))
    }
  }

  return (
    <div className="mx-auto flex max-w-[1160px] flex-col gap-3 md:h-[calc(100dvh-56px-28px)] md:overflow-hidden lg:h-[calc(100dvh-64px-48px)] lg:gap-4">
      <PageHeader
        title={t('emp.title')}
        sub={t('emp.sub')}
        action={
          <div className="flex flex-col items-end gap-1">
            <Button size="lg" disabled={full} title={full ? t('emp.full', { max: MAX_ACTIVE_EMPLOYEES }) : undefined} onClick={() => setAdding(true)}>
              {t('emp.add')}
            </Button>
            <span className={full ? 'text-xs font-semibold text-warning' : 'text-xs text-ink-muted'}>{t('emp.count', { n: activeCount, max: MAX_ACTIVE_EMPLOYEES })}</span>
          </div>
        }
      />
      {error && <ErrorBox text={te(error)!} />}
      {full && <InsetCard className="flex-none text-xs leading-normal text-ink-soft lg:text-sm">{t('emp.full', { max: MAX_ACTIVE_EMPLOYEES })}</InsetCard>}
      <div className="flex flex-none flex-wrap items-center gap-2">
        <SearchBox value={q} onChange={setQ} label={t('emp.search')} />
        <Segmented
          size="sm"
          label={t('common.status')}
          value={status}
          onChange={setStatus}
          options={[
            { value: 'active', label: t('emp.active') },
            { value: 'inactive', label: t('emp.inactive') },
            { value: 'all', label: t('emp.all') },
          ]}
        />
      </div>
      <Card className="scroll-touch min-h-0 flex-1 overflow-auto p-0">
        <table className="w-full min-w-[760px] border-collapse text-xs md:text-[13px] lg:text-sm">
          <thead className="sticky top-0 z-10 bg-page">
            <tr className="border-b border-line text-left text-xs text-ink-muted">
              <th className="px-4 py-3 font-bold">{t('common.name')}</th>
              <th className="px-3.5 py-3 font-bold">{t('emp.col.role')}</th>
              <th className="px-3.5 py-3 font-bold">{t('emp.col.pin')}</th>
              <th className="px-3.5 py-3 font-bold">{t('common.status')}</th>
              <th className="px-3.5 py-3 font-bold">{t('emp.col.session')}</th>
              <th className="px-4 py-3 text-right font-bold">{t('common.actions')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line-soft">
            {visible.map((e) => (
              <tr key={e.id}>
                <td className="px-4 py-2.5 font-bold">{e.name}</td>
                <td className="px-3.5 py-2.5">
                  <Badge tone={e.role === 'kasir' ? 'brand' : e.role === 'supervisor' ? 'core' : 'neutral'}>{t(`role.${e.role}`)}</Badge>
                </td>
                <td className="px-3.5 py-2.5 tracking-[0.2em] text-ink-soft">••••</td>
                <td className={e.active ? 'px-3.5 py-2.5 font-bold text-success' : 'px-3.5 py-2.5 font-bold text-ink-muted'}>{e.active ? t('emp.active') : t('emp.inactive')}</td>
                <td className="px-3.5 py-2.5 text-ink-soft">
                  {sessions[e.id] ? (
                    <span className="inline-flex items-center gap-2">
                      {t('emp.sessionAt', { device: `${sessions[e.id]!.device.name} (${sessions[e.id]!.device.code})`, time: fmtTime(sessions[e.id]!.startedAt) })}
                      <Button variant="ghost" size="sm" onClick={() => void kick(sessions[e.id]!)}>
                        {t('emp.kick')}
                      </Button>
                    </span>
                  ) : (
                    <span className="text-ink-muted">-</span>
                  )}
                </td>
                <td className="px-4 py-2 text-right whitespace-nowrap">
                  <Button variant="secondary" size="sm" onClick={() => setEditFor(e)}>
                    {t('common.edit')}
                  </Button>{' '}
                  <Button variant="secondary" size="sm" onClick={() => setResetFor(e)}>
                    {t('emp.resetPin')}
                  </Button>{' '}
                  {e.role !== 'pemilik' && (
                    <Button variant={e.active ? 'danger' : 'ghost'} size="sm" disabled={!e.active && full} title={!e.active && full ? t('emp.full', { max: MAX_ACTIVE_EMPLOYEES }) : undefined} onClick={() => toggle(e)}>
                      {e.active ? t('emp.deactivate') : t('emp.activate')}
                    </Button>
                  )}
                </td>
              </tr>
            ))}
            {visible.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-sm text-ink-muted">
                  {t('emp.noMatch')}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </Card>
      <div className="grid flex-none gap-2.5 md:grid-cols-3">
        <Card className="p-3 text-xs">
          <strong className="block text-ink">{t('role.kasir')}</strong>
          <span className="text-ink-soft">{t('emp.role.kasirDesc')}</span>
        </Card>
        <Card className="p-3 text-xs">
          <strong className="block text-ink">{t('role.supervisor')}</strong>
          <span className="text-ink-soft">{t('emp.role.supervisorDesc')}</span>
        </Card>
        <Card className="p-3 text-xs">
          <strong className="block text-ink">{t('role.pemilik')}</strong>
          <span className="text-ink-soft">{t('emp.role.pemilikDesc')}</span>
        </Card>
      </div>
      <p className="m-0 flex-none text-xs text-ink-muted">{t('emp.sessionNote')}</p>
      <AddDialog open={adding} onClose={() => setAdding(false)} onDone={after} />
      <ResetDialog employee={resetFor} onClose={() => setResetFor(null)} onDone={after} />
      <Dialog open={!!editFor} onClose={() => setEditFor(null)} title={t('emp.editTitle', { name: editFor?.name ?? '' })}>
        {editFor && <EditForm key={editFor.id} employee={editFor} onClose={() => setEditFor(null)} onDone={after} />}
      </Dialog>
    </div>
  )
}

/** Ubah nama dan peran. Peran pemilik tidak bisa diubah dari sini (pemilik terikat akun email). */
function EditForm({ employee, onClose, onDone }: { employee: Employee; onClose: () => void; onDone: () => void }) {
  const t = useT()
  const te = useTErr()
  const [name, setName] = useState(employee.name)
  const [role, setRole] = useState(employee.role)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const isOwner = employee.role === 'pemilik'
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const r = employeeProfileSchema.safeParse({ name, role })
    if (!r.success) return setErrors(Object.fromEntries(r.error.issues.map((i) => [String(i.path[0]), i.message])))
    setErrors({})
    setBusy(true)
    try {
      await container().admin.updateEmployee(employee.id, isOwner ? { name: r.data.name } : { name: r.data.name, role: r.data.role as 'kasir' | 'supervisor' })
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
      <TextField label={t('common.name')} value={name} maxLength={30} onChange={(e) => setName(e.target.value)} error={te(errors.name)} autoFocus />
      {isOwner ? (
        <InsetCard className="text-sm text-ink-soft">{t('emp.ownerRoleFixed')}</InsetCard>
      ) : (
        <SelectField label={t('emp.col.role')} value={role} onChange={(e) => setRole(e.target.value as 'kasir' | 'supervisor')}>
          <option value="kasir">{t('role.kasir')}</option>
          <option value="supervisor">{t('role.supervisor')}</option>
        </SelectField>
      )}
      {err && <ErrorBox text={te(err)!} />}
      <FormButtons onClose={onClose} busy={busy} label={t('common.save')} />
    </form>
  )
}

function AddDialog({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: () => void }) {
  const t = useT()
  const te = useTErr()
  const f = useZodForm(employeeInputSchema, { name: '', role: 'kasir', pin: '' })
  const [err, setErr] = useState<string | null>(null)
  const submit = f.handleSubmit(async (data) => {
    try {
      await container().admin.createEmployee(data)
      f.reset()
      onDone()
      onClose()
    } catch (e) {
      setErr(errorMessage(e))
    }
  })
  return (
    <Dialog open={open} onClose={onClose} title={t('emp.add')}>
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <TextField label={t('common.name')} placeholder={t('emp.namePlaceholder')} value={f.values.name} onChange={(e) => f.set('name', e.target.value)} error={te(f.errors.name)} />
        <SelectField label={t('emp.col.role')} value={f.values.role} onChange={(e) => f.set('role', e.target.value as 'kasir' | 'supervisor')}>
          <option value="kasir">{t('role.kasir')}</option>
          <option value="supervisor">{t('role.supervisor')}</option>
        </SelectField>
        <TextField
          label={t('emp.pin4')}
          type="password"
          inputMode="numeric"
          maxLength={6}
          value={f.values.pin}
          onChange={(e) => f.set('pin', e.target.value.replace(/\D/g, ''))}
          error={te(f.errors.pin)}
          hint={t('emp.pinHint')}
        />
        {err && <ErrorBox text={te(err)!} />}
        <div className="flex gap-2">
          <Button variant="secondary" size="lg" className="flex-1" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" size="lg" className="flex-[2]">
            {t('common.save')}
          </Button>
        </div>
      </form>
    </Dialog>
  )
}

function ResetDialog({ employee, onClose, onDone }: { employee: Employee | null; onClose: () => void; onDone: () => void }) {
  const t = useT()
  const te = useTErr()
  const [pin, setPin] = useState('')
  const [err, setErr] = useState<string | null>(null)
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const r = pinSchema.safeParse(pin)
    if (!r.success) return setErr(r.error.issues[0].message)
    try {
      await container().admin.updateEmployee(employee!.id, { pin })
      setPin('')
      onDone()
      onClose()
    } catch (x) {
      setErr(errorMessage(x))
    }
  }
  return (
    <Dialog open={!!employee} onClose={onClose} title={t('emp.resetTitle', { name: employee?.name ?? '' })}>
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <TextField label={t('emp.newPin')} type="password" inputMode="numeric" maxLength={6} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))} error={te(err)} />
        <div className="flex gap-2">
          <Button variant="secondary" size="lg" className="flex-1" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" size="lg" className="flex-[2]">
            {t('emp.savePin')}
          </Button>
        </div>
      </form>
    </Dialog>
  )
}
