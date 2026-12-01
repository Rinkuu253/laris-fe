import type { ReactNode } from 'react'
import { Button, Dialog, Icon } from '../../components/ui'
import { useT } from '../../i18n/useT'

/** Judul halaman area pemilik, dengan aksi utama di kanan. */
export function PageHeader({ title, sub, action }: { title: string; sub: string; action?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="flex flex-col gap-1">
        <h1 className="m-0 text-[28px] font-extrabold tracking-tight">{title}</h1>
        <span className="text-[15px] text-ink-muted">{sub}</span>
      </div>
      {action}
    </header>
  )
}

export function SearchBox({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  return (
    <label className="flex h-11 min-w-[200px] flex-1 items-center gap-2 rounded-control border border-line-strong bg-card px-3.5">
      <Icon name="search" className="text-ink-muted" />
      <span className="sr-only">{label}</span>
      <input value={value} onChange={(e) => onChange(e.target.value)} type="search" placeholder={label} className="h-full min-w-0 flex-1 border-0 bg-transparent outline-none" />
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
