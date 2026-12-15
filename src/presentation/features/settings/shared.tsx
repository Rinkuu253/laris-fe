import type { ReactNode } from 'react'
import { Button, Dialog, Icon } from '../../components/ui'
import { AdminPageHeader } from '../../components/layout/AdminHeaderContext'
import { useT } from '../../i18n/useT'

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
