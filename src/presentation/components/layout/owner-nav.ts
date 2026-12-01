import type { IconName } from '../ui'
import type { MessageKey } from '../../i18n/messages'

/** Navigasi area pemilik, dipakai sidebar dan breadcrumb. */
export const ownerNav: Array<{ to: string; label: MessageKey; icon: IconName }> = [
  { to: '/admin', label: 'nav.summary', icon: 'chart' },
  { to: '/admin/menu', label: 'nav.menu', icon: 'menu' },
  { to: '/admin/meja', label: 'nav.tables', icon: 'table' },
  { to: '/admin/pembayaran', label: 'nav.payment', icon: 'card' },
  { to: '/admin/karyawan', label: 'nav.employees', icon: 'users' },
  { to: '/admin/perangkat', label: 'nav.devices', icon: 'tablet' },
  { to: '/admin/struk', label: 'nav.receipt', icon: 'receipt' },
]
