import { useCallback, useEffect, useState } from 'react'
import { Badge, Button, Card, Dialog, InsetCard, SelectField, TextField } from '../../components/ui'
import { ErrorBox } from '../auth/LoginPage'
import { useZodForm } from '../../hooks/useZodForm'
import { container } from '@/di/container'
import { employeeInputSchema, pinSchema, type Employee } from '@/domain/entities/employee'
import { errorMessage } from '@/core/lib/result'
import { useSyncStore } from '../../stores/sync-store'
import { useT, useTErr } from '../../i18n/useT'

/** Karyawan dan PIN 4 digit. Perubahan sampai ke perangkat saat sinkron berikutnya. */
export function EmployeesPage() {
  const t = useT()
  const te = useTErr()
  const [list, setList] = useState<Employee[]>([])
  const [error, setError] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const [resetFor, setResetFor] = useState<Employee | null>(null)

  const load = useCallback(() => {
    container().admin.employees().then(setList).catch((e) => setError(errorMessage(e)))
  }, [])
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
    <div className="mx-auto flex max-w-[1100px] flex-col gap-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="m-0 text-[28px] font-extrabold tracking-tight">{t('emp.title')}</h1>
          <span className="text-[15px] text-ink-muted">{t('emp.sub')}</span>
        </div>
        <Button size="lg" onClick={() => setAdding(true)}>
          {t('emp.add')}
        </Button>
      </header>
      {error && <ErrorBox text={te(error)!} />}
      <Card className="overflow-x-auto p-0">
        <table className="w-full min-w-[640px] border-collapse text-[15px]">
          <thead>
            <tr className="text-left text-[13px] text-ink-muted">
              <th className="px-[18px] py-3.5 font-bold">{t('common.name')}</th>
              <th className="px-[18px] py-3.5 font-bold">{t('emp.col.role')}</th>
              <th className="px-[18px] py-3.5 font-bold">{t('emp.col.pin')}</th>
              <th className="px-[18px] py-3.5 font-bold">{t('common.status')}</th>
              <th className="px-[18px] py-3.5">
                <span className="sr-only">{t('common.actions')}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {list.map((e) => (
              <tr key={e.id} className="border-t border-line-soft">
                <td className="px-[18px] py-3.5 font-bold">{e.name}</td>
                <td className="px-[18px] py-3.5">
                  <Badge tone={e.role === 'kasir' ? 'brand' : e.role === 'supervisor' ? 'core' : 'neutral'}>{t(`role.${e.role}`)}</Badge>
                </td>
                <td className="px-[18px] py-3.5 tracking-[0.2em] text-ink-soft">••••</td>
                <td className={e.active ? 'px-[18px] py-3.5 text-sm font-bold text-success' : 'px-[18px] py-3.5 text-sm font-bold text-ink-muted'}>{e.active ? t('emp.active') : t('emp.inactive')}</td>
                <td className="px-[18px] py-2.5 text-right whitespace-nowrap">
                  <Button variant="secondary" size="sm" onClick={() => setResetFor(e)}>
                    {t('emp.resetPin')}
                  </Button>{' '}
                  {e.role !== 'pemilik' && (
                    <Button variant={e.active ? 'danger' : 'ghost'} size="sm" onClick={() => toggle(e)}>
                      {e.active ? t('emp.deactivate') : t('emp.activate')}
                    </Button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      <Card className="grid gap-3 p-5 md:grid-cols-3">
        <InsetCard>
          <strong className="block">{t('role.kasir')}</strong>
          <span className="text-sm text-ink-soft">{t('emp.role.kasirDesc')}</span>
        </InsetCard>
        <InsetCard>
          <strong className="block">{t('role.supervisor')}</strong>
          <span className="text-sm text-ink-soft">{t('emp.role.supervisorDesc')}</span>
        </InsetCard>
        <InsetCard>
          <strong className="block">{t('role.pemilik')}</strong>
          <span className="text-sm text-ink-soft">{t('emp.role.pemilikDesc')}</span>
        </InsetCard>
      </Card>
      <AddDialog open={adding} onClose={() => setAdding(false)} onDone={after} />
      <ResetDialog employee={resetFor} onClose={() => setResetFor(null)} onDone={after} />
    </div>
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
          maxLength={4}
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
        <TextField label={t('emp.newPin')} type="password" inputMode="numeric" maxLength={4} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} error={te(err)} />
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
