import type { IconName } from '../ui'
import type { MessageKey } from '../../i18n/messages'

/** Navigasi area pemilik, dipakai sidebar dan breadcrumb. */
export const ownerNav: Array<{ to: string; label: MessageKey; icon: IconName }> = [
  { to: '/admin', label: 'nav.summary', icon: 'chart' },
  { to: '/admin/menu', label: 'nav.menu', icon: 'menu' },
  { to: '/admin/karyawan', label: 'nav.employees', icon: 'users' },
  { to: '/admin/struk', label: 'nav.receipt', icon: 'receipt' },
]
