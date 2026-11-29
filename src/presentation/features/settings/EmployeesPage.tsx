import { useCallback, useEffect, useState } from 'react'
import { Badge, Button, Card, Dialog, InsetCard, SelectField, TextField } from '../../components/ui'
import { ErrorBox } from '../auth/LoginPage'
import { useZodForm } from '../../hooks/useZodForm'
import { container } from '@/di/container'
import { employeeInputSchema, pinSchema, roleLabel, type Employee } from '@/domain/entities/employee'
import { errorMessage } from '@/core/lib/result'
import { useSyncStore } from '../../stores/sync-store'

/** Karyawan dan PIN 4 digit. Perubahan sampai ke perangkat saat sinkron berikutnya. */
export function EmployeesPage() {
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
          <h1 className="m-0 text-[28px] font-extrabold tracking-tight">Karyawan dan PIN</h1>
          <span className="text-[15px] text-ink-muted">Karyawan masuk ke kasir dengan PIN 4 digit. Perubahan sampai ke perangkat saat sinkron berikutnya.</span>
        </div>
        <Button size="lg" onClick={() => setAdding(true)}>
          Tambah karyawan
        </Button>
      </header>
      {error && <ErrorBox text={error} />}
      <Card className="overflow-x-auto p-0">
        <table className="w-full min-w-[640px] border-collapse text-[15px]">
          <thead>
            <tr className="text-left text-[13px] text-ink-muted">
              <th className="px-[18px] py-3.5 font-bold">Nama</th>
              <th className="px-[18px] py-3.5 font-bold">Peran</th>
              <th className="px-[18px] py-3.5 font-bold">PIN</th>
              <th className="px-[18px] py-3.5 font-bold">Status</th>
              <th className="px-[18px] py-3.5">
                <span className="sr-only">Aksi</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {list.map((e) => (
              <tr key={e.id} className="border-t border-line-soft">
                <td className="px-[18px] py-3.5 font-bold">{e.name}</td>
                <td className="px-[18px] py-3.5">
                  <Badge tone={e.role === 'kasir' ? 'brand' : e.role === 'supervisor' ? 'core' : 'neutral'}>{roleLabel[e.role]}</Badge>
                </td>
                <td className="px-[18px] py-3.5 tracking-[0.2em] text-ink-soft">••••</td>
                <td className={e.active ? 'px-[18px] py-3.5 text-sm font-bold text-success' : 'px-[18px] py-3.5 text-sm font-bold text-ink-muted'}>{e.active ? 'Aktif' : 'Nonaktif'}</td>
                <td className="px-[18px] py-2.5 text-right whitespace-nowrap">
                  <Button variant="secondary" size="sm" onClick={() => setResetFor(e)}>
                    Atur ulang PIN
                  </Button>{' '}
                  {e.role !== 'pemilik' && (
                    <Button variant={e.active ? 'danger' : 'ghost'} size="sm" onClick={() => toggle(e)}>
                      {e.active ? 'Nonaktifkan' : 'Aktifkan'}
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
          <strong className="block">Kasir</strong>
          <span className="text-sm text-ink-soft">Transaksi, item custom, ubah harga, buka dan tutup shift.</span>
        </InsetCard>
        <InsetCard>
          <strong className="block">Supervisor</strong>
          <span className="text-sm text-ink-soft">Semua hak kasir, ditambah PIN-nya dipakai menyetujui batal dan refund.</span>
        </InsetCard>
        <InsetCard>
          <strong className="block">Pemilik</strong>
          <span className="text-sm text-ink-soft">Semua hak, plus dashboard, menu, struk, dan karyawan lewat akun email.</span>
        </InsetCard>
      </Card>
      <AddDialog open={adding} onClose={() => setAdding(false)} onDone={after} />
      <ResetDialog employee={resetFor} onClose={() => setResetFor(null)} onDone={after} />
    </div>
  )
}

function AddDialog({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: () => void }) {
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
    <Dialog open={open} onClose={onClose} title="Tambah karyawan">
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <TextField label="Nama" placeholder="Nama panggilan" value={f.values.name} onChange={(e) => f.set('name', e.target.value)} error={f.errors.name} />
        <SelectField label="Peran" value={f.values.role} onChange={(e) => f.set('role', e.target.value as 'kasir' | 'supervisor')}>
          <option value="kasir">Kasir</option>
          <option value="supervisor">Supervisor</option>
        </SelectField>
        <TextField
          label="PIN 4 digit"
          type="password"
          inputMode="numeric"
          maxLength={4}
          value={f.values.pin}
          onChange={(e) => f.set('pin', e.target.value.replace(/\D/g, ''))}
          error={f.errors.pin}
          hint="Tidak boleh 1234, 0000, atau angka yang mudah ditebak."
        />
        {err && <ErrorBox text={err} />}
        <div className="flex gap-2">
          <Button variant="secondary" size="lg" className="flex-1" onClick={onClose}>
            Batal
          </Button>
          <Button type="submit" size="lg" className="flex-[2]">
            Simpan
          </Button>
        </div>
      </form>
    </Dialog>
  )
}

function ResetDialog({ employee, onClose, onDone }: { employee: Employee | null; onClose: () => void; onDone: () => void }) {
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
    <Dialog open={!!employee} onClose={onClose} title={`Atur ulang PIN ${employee?.name ?? ''}`}>
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <TextField label="PIN baru" type="password" inputMode="numeric" maxLength={4} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} error={err ?? undefined} />
        <div className="flex gap-2">
          <Button variant="secondary" size="lg" className="flex-1" onClick={onClose}>
            Batal
          </Button>
          <Button type="submit" size="lg" className="flex-[2]">
            Simpan PIN
          </Button>
        </div>
      </form>
    </Dialog>
  )
}
