import type { IconName } from '../ui'
import type { MessageKey } from '../../i18n/messages'

export interface OwnerNavItem {
  kind: 'item'
  to: string
  label: MessageKey
  icon: IconName
  /** Hanya untuk akun admin platform (owner.isPlatformAdmin). */
  platformAdmin?: boolean
}

export interface OwnerNavChild {
  to: string
  label: MessageKey
}

export interface OwnerNavGroup {
  kind: 'group'
  id: 'reports' | 'products' | 'services'
  label: MessageKey
  icon: IconName
  children: OwnerNavChild[]
}

export type OwnerNavNode = OwnerNavItem | OwnerNavGroup

/** Struktur navigasi accordion area kelola, dipakai sidebar PC dan drawer tablet. */
export const ownerNavTree: OwnerNavNode[] = [
  { kind: 'item', to: '/admin/rekap', label: 'nav.rekap', icon: 'wallet' },
  {
    kind: 'group',
    id: 'reports',
    label: 'nav.group.reports',
    icon: 'doc',
    children: [
      { to: '/admin', label: 'nav.summary' },
      { to: '/admin/laporan/kategori', label: 'nav.repCategory' },
      { to: '/admin/laporan/produk', label: 'nav.repProduct' },
      { to: '/admin/laporan/pajak', label: 'nav.repTax' },
      { to: '/admin/laporan/pegawai', label: 'nav.repEmployee' },
      { to: '/admin/laporan/absensi', label: 'nav.repAttendance' },
      { to: '/admin/transaksi', label: 'nav.transactions' },
    ],
  },
  {
    kind: 'group',
    id: 'products',
    label: 'nav.group.products',
    icon: 'layers',
    children: [
      { to: '/admin/menu', label: 'nav.menu' },
      { to: '/admin/addon', label: 'nav.addons' },
      { to: '/admin/diskon', label: 'nav.discounts' },
      { to: '/admin/pajak', label: 'nav.tax' },
    ],
  },
  {
    kind: 'group',
    id: 'services',
    label: 'nav.group.services',
    icon: 'star',
    children: [
      { to: '/admin/member', label: 'nav.members' },
      { to: '/admin/meja', label: 'nav.tables' },
    ],
  },
  { kind: 'item', to: '/admin/pembayaran', label: 'nav.payment', icon: 'card' },
  { kind: 'item', to: '/admin/karyawan', label: 'nav.employees', icon: 'users' },
  { kind: 'item', to: '/admin/perangkat', label: 'nav.devices', icon: 'tablet' },
  { kind: 'item', to: '/admin/outlet', label: 'nav.outlet', icon: 'store' },
  { kind: 'item', to: '/admin/struk', label: 'nav.receipt', icon: 'receipt' },
  { kind: 'item', to: '/admin/undangan', label: 'nav.invitations', icon: 'users', platformAdmin: true },
]

/** Daftar datar semua rute kelola untuk pencocokan breadcrumb Topbar. */
export const ownerNav: Array<{ to: string; label: MessageKey; icon: IconName }> = ownerNavTree.flatMap((node) =>
  node.kind === 'item'
    ? [{ to: node.to, label: node.label, icon: node.icon }]
    : node.children.map((ch) => ({ to: ch.to, label: ch.label, icon: node.icon })),
)

/** Cari ID grup yang berisi pathname aktif (untuk membuka grup secara default). */
export function groupForPath(pathname: string): OwnerNavGroup['id'] | null {
  const clean = pathname.replace(/\/$/, '') || '/admin'
  for (const node of ownerNavTree) {
    if (node.kind === 'group' && node.children.some((c) => c.to === clean)) return node.id
  }
  return null
}
