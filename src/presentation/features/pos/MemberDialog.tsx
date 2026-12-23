import { useMemo, useState } from 'react'
import { Button, Dialog, Icon, TextField } from '../../components/ui'
import { container } from '@/di/container'
import { formatPhone, searchMembers, toOrderMember, type Member, type MemberSettings, type OrderMember } from '@/domain/entities/member'
import { registerMember } from '@/domain/usecases/register-member'
import { formatPlain } from '@/core/lib/money'
import { errorMessage } from '@/core/lib/result'
import { cn } from '@/core/lib/cn'

interface Props {
  open: boolean
  members: Member[]
  settings: MemberSettings
  current: OrderMember | null
  onClose: () => void
  onPick: (m: OrderMember | null) => void
}

/**
 * Pasang member ke pesanan (opsional). Cari nama/no HP dari salinan di perangkat,
 * atau daftar member baru dengan nama + no HP. Jalan juga saat offline.
 */
export function MemberDialog({ open, members, settings, current, onClose, onPick }: Props) {
  return (
    <Dialog open={open} onClose={onClose} title="Member" description="Opsional. Pesanan tetap bisa dibayar tanpa member." className="max-w-[520px]">
      {open && <Body members={members} settings={settings} current={current} onClose={onClose} onPick={onPick} />}
    </Dialog>
  )
}

function Body({ members, settings, current, onClose, onPick }: Omit<Props, 'open'>) {
  const [q, setQ] = useState('')
  const [form, setForm] = useState<{ name: string; phone: string } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const hits = useMemo(() => searchMembers(members, q, 20), [members, q])

  const pick = (m: OrderMember | null) => {
    onPick(m)
    onClose()
  }

  const startNew = () => {
    const digits = q.replace(/\D/g, '')
    const looksPhone = digits.length >= 6 && digits.length >= q.trim().length - 3
    setForm({ name: looksPhone ? '' : q.trim(), phone: looksPhone ? q.trim() : '' })
    setError(null)
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form) return
    setBusy(true)
    try {
      const m = await registerMember(container().members, { name: form.name, phone: form.phone, email: '', birthDate: '', note: '' })
      pick(toOrderMember(m))
    } catch (x) {
      setError(errorMessage(x))
    } finally {
      setBusy(false)
    }
  }

  if (form) {
    return (
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <span className="text-sm font-semibold">Daftar member baru</span>
        <TextField label="Nama" value={form.name} maxLength={60} autoComplete="off" onChange={(e) => setForm({ ...form, name: e.target.value })} autoFocus={!form.name} />
        <TextField label="No HP" type="tel" inputMode="tel" placeholder="0812-3456-7890" autoComplete="off" value={form.phone} maxLength={20} onChange={(e) => setForm({ ...form, phone: e.target.value })} autoFocus={!!form.name} />
        {error && <span className="text-[13px] font-semibold text-danger">{error}</span>}
        <p className="m-0 rounded-control bg-page px-3.5 py-3 text-[13px] leading-normal text-ink-soft">Data lain (email, tanggal lahir) bisa dilengkapi pemilik di dashboard.</p>
        <div className="flex gap-2">
          <Button variant="secondary" size="lg" className="flex-1" onClick={() => setForm(null)}>
            Kembali
          </Button>
          <Button type="submit" size="lg" className="flex-[2]" loading={busy} disabled={!form.name.trim() || !form.phone.trim()}>
            Daftar dan pasang
          </Button>
        </div>
      </form>
    )
  }

  return (
    <div className="flex flex-col gap-3">
      <label className="flex h-12 items-center gap-2 rounded-control border border-line-strong bg-card px-3.5">
        <Icon name="search" className="text-ink-muted" />
        <span className="sr-only">Cari member</span>
        <input value={q} onChange={(e) => setQ(e.target.value)} type="search" enterKeyHint="search" placeholder="Cari nama atau no HP" className="h-full min-w-0 flex-1 border-0 bg-transparent text-base outline-none" />
      </label>
      <div className="flex max-h-[min(50dvh,360px)] flex-col gap-2 overflow-y-auto overscroll-contain">
        {hits.map((m) => {
          const on = current?.id === m.id
          return (
            <button
              key={m.id}
              type="button"
              aria-pressed={on}
              onClick={() => pick(toOrderMember(m))}
              className={cn(
                'flex min-h-[60px] cursor-pointer items-center justify-between gap-3 rounded-control border-2 px-3.5 py-2 text-left select-none active:scale-[0.98]',
                on ? 'border-brand bg-brand-soft' : 'border-line bg-card active:bg-sunken',
              )}
            >
              <span className="flex min-w-0 flex-col">
                <span className="text-[15px] font-extrabold text-ink">{m.name}</span>
                <span className="text-[13px] text-ink-soft">{formatPhone(m.phone)}</span>
              </span>
              {(settings.pointsOn || m.points !== 0) && (
                <span className="flex flex-none flex-col items-end text-[13px] font-semibold text-ink-soft">
                  {formatPlain(m.points)} poin
                  {!settings.pointsOn && <span className="text-[11px] font-medium text-ink-muted">dibekukan</span>}
                </span>
              )}
            </button>
          )
        })}
        {hits.length === 0 && <p className="m-0 p-4 text-center text-sm text-ink-muted">{q.trim() ? 'Member tidak ditemukan.' : 'Belum ada member.'}</p>}
      </div>
      <div className="flex flex-wrap gap-2">
        {current && (
          <Button variant="danger" size="lg" className="flex-1" onClick={() => pick(null)}>
            Lepas member
          </Button>
        )}
        <Button variant="secondary" size="lg" className="flex-[2]" onClick={startNew}>
          <Icon name="plus" /> Daftar member baru
        </Button>
      </div>
    </div>
  )
}
