import { useMemo, type ReactNode } from 'react'
import { Button, Dialog, Icon } from '../../components/ui'
import { AdminPageHeader } from '../../components/layout/AdminHeaderContext'
import { useT } from '../../i18n/useT'
import type { MenuItem } from '@/domain/entities/menu'
import { cn } from '@/core/lib/cn'

/** Judul halaman area pemilik, otomatis menyatu ke header tunggal di tablet dan tampil penuh di PC. */
export function PageHeader({ title, sub, action }: { title: string; sub: string; action?: ReactNode }) {
  return <AdminPageHeader title={title} subtitle={sub} actions={action} />
}

export function SearchBox({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  return (
    <label className="flex h-9 min-w-[180px] flex-1 items-center gap-2 rounded-control border border-line-strong bg-card px-3 text-xs lg:h-11 lg:px-3.5 lg:text-sm">
      <Icon name="search" size={16} className="text-ink-muted" />
      <span className="sr-only">{label}</span>
      <input value={value} onChange={(e) => onChange(e.target.value)} type="search" placeholder={label} className="h-full min-w-0 flex-1 border-0 bg-transparent text-xs outline-none lg:text-sm" />
    </label>
  )
}

export function FormButtons({ onClose, busy, label }: { onClose: () => void; busy?: boolean; label: string }) {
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

/** Dialog konfirmasi tindakan berisiko (hapus, cabut). */
export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  onClose,
  onConfirm,
}: {
  open: boolean
  title: string
  description: string
  confirmLabel: string
  onClose: () => void
  onConfirm: () => void
}) {
  const t = useT()
  return (
    <Dialog open={open} onClose={onClose} title={title} description={description}>
      <div className="flex gap-2">
        <Button variant="secondary" size="lg" className="flex-1" onClick={onClose}>
          {t('common.cancel')}
        </Button>
        <Button
          size="lg"
          className="flex-[2] bg-danger hover:bg-danger active:bg-danger"
          onClick={() => {
            onClose()
            onConfirm()
          }}
        >
          {confirmLabel}
        </Button>
      </div>
    </Dialog>
  )
}

/** Tombol naik/turun urutan di tabel master. */
export function MoveButton({ label, up, disabled, onClick }: { label: string; up?: boolean; disabled: boolean; onClick: () => void }) {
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

/** Daftar centang menu untuk memasang add-on atau kategori add-on. */
export function MenuPicker({ menu, picked, onChange, hint }: { menu: MenuItem[]; picked: Set<string>; onChange: (v: Set<string>) => void; hint: string }) {
  const t = useT()
  const sorted = useMemo(() => [...menu].sort((a, b) => a.name.localeCompare(b.name, 'id')), [menu])
  const toggle = (id: string) => {
    const n = new Set(picked)
    if (n.has(id)) n.delete(id)
    else n.add(id)
    onChange(n)
  }
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="text-sm font-semibold">{t('add.menus')}</span>
        {menu.length > 0 && (
          <span className="flex gap-1">
            <Button variant="ghost" size="sm" onClick={() => onChange(new Set(menu.map((m) => m.id)))}>
              {t('add.selectAll')}
            </Button>
            <Button variant="ghost" size="sm" onClick={() => onChange(new Set())}>
              {t('add.clearAll')}
            </Button>
          </span>
        )}
      </div>
      <span className="text-[13px] text-ink-muted">{hint}</span>
      {menu.length === 0 ? (
        <p className="m-0 text-sm text-ink-muted">{t('add.noMenu')}</p>
      ) : (
        <div className="grid max-h-[260px] grid-cols-1 gap-1 overflow-y-auto rounded-control border border-line p-1 sm:grid-cols-2">
          {sorted.map((m) => (
            <label key={m.id} className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-control px-2.5 text-[15px] hover:bg-sunken">
              <input type="checkbox" checked={picked.has(m.id)} onChange={() => toggle(m.id)} className="size-5 accent-[var(--color-brand)]" />
              <span className="min-w-0 truncate">{m.name}</span>
            </label>
          ))}
        </div>
      )}
    </div>
  )
}
