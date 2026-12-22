import { useBilingual } from '../../i18n/useT'

export function LocalOnlyNotice({ show }: { show: boolean }) {
  const bi = useBilingual()
  if (!show) return null
  return (
    <div role="status" className="flex-none rounded-control bg-warning-soft px-3.5 py-2 text-xs font-semibold text-warning">
      {bi(
        'Server tidak terjangkau. Angka di bawah hanya dari transaksi di perangkat ini.',
        'Cannot reach the server. Figures below only include this device.',
      )}
    </div>
  )
}
