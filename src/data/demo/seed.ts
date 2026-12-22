import type { DiningTable } from '@/domain/entities/table'
import { defaultPaymentSettings, type PaymentSettings } from '@/domain/entities/payment-settings'
import type { AddonGroup, Category, MenuItem, SharedAddon } from '@/domain/entities/menu'
import type { Member } from '@/domain/entities/member'
import type { Discount } from '@/domain/entities/discount'
import type { OutletProfile } from '@/domain/entities/outlet-profile'
import type { Employee } from '@/domain/entities/employee'
import type { ReceiptSettings } from '@/domain/entities/receipt-settings'
import { hashPin } from '@/core/lib/crypto'

/** Data contoh untuk mode demo (tanpa backend). Bukan data asli. */
export const demoTenant = { id: 'demo-tenant', name: 'Kopi Mat' }
export const demoOwner = { id: 'demo-owner', name: 'Mat', email: 'pemilik@kafe-anda.id' }

export const demoCategories: Category[] = [
  { id: 'kopi', name: 'Kopi', sort: 1, deleted: false },
  { id: 'nonkopi', name: 'Non kopi', sort: 2, deleted: false },
  { id: 'makanan', name: 'Makanan', sort: 3, deleted: false },
  { id: 'snack', name: 'Snack', sort: 4, deleted: false },
]

/** Add-on bersama: dipakai banyak menu kopi/susu. */
export const demoSharedAddons: SharedAddon[] = [
  { id: 'a-shot', name: 'Extra shot', price: 5000, available: true, sort: 1, deleted: false },
  { id: 'a-oat', name: 'Oat milk', price: 6000, available: true, sort: 2, deleted: false },
  { id: 'a-less', name: 'Less sugar', price: 0, available: true, sort: 3, deleted: false },
]

/** Kategori add-on contoh: satu wajib pilih satu, satu opsional dengan batas. */
export const demoAddonGroups: AddonGroup[] = [
  {
    id: 'g-suhu',
    name: 'Penyajian',
    required: true,
    multiple: false,
    maxSelect: null,
    options: [
      { id: 'g-suhu-dingin', name: 'Dingin', price: 0, available: true },
      { id: 'g-suhu-panas', name: 'Panas', price: 0, available: true },
    ],
    sort: 1,
    deleted: false,
  },
  {
    id: 'g-topping',
    name: 'Topping',
    required: false,
    multiple: true,
    maxSelect: 2,
    options: [
      { id: 'g-topping-jelly', name: 'Coffee jelly', price: 4000, available: true },
      { id: 'g-topping-cream', name: 'Whipped cream', price: 5000, available: true },
      { id: 'g-topping-boba', name: 'Boba', price: 5000, available: true },
    ],
    sort: 2,
    deleted: false,
  },
]
const cheese = { id: 'a-keju', name: 'Extra keju', price: 5000 }
const egg = { id: 'a-telur', name: 'Telur ceplok', price: 5000 }

const m = (id: string, name: string, price: number, categoryId: string, addons = [] as MenuItem['addons'], available = true, addonIds: string[] = [], addonGroupIds: string[] = []): MenuItem => ({
  id,
  name,
  price,
  // Contoh harga ojol: naik sekitar 20% untuk menutup komisi aplikasi.
  onlinePrice: Math.round((price * 1.2) / 1000) * 1000,
  categoryId,
  addons,
  addonIds,
  addonGroupIds,
  available,
  deleted: false,
})

export const demoMenu: MenuItem[] = [
  m('m1', 'Kopi Susu Gula Aren', 22000, 'kopi', [], true, ['a-shot', 'a-oat', 'a-less']),
  m('m2', 'Americano', 20000, 'kopi', [], true, ['a-shot', 'a-less']),
  m('m3', 'Cafe Latte', 25000, 'kopi', [], true, ['a-shot', 'a-oat', 'a-less'], ['g-suhu', 'g-topping']),
  m('m4', 'Matcha Latte', 28000, 'nonkopi', [], true, ['a-oat', 'a-less']),
  m('m5', 'Es Teh Manis', 10000, 'nonkopi', [], true, ['a-less']),
  m('m6', 'Croissant Butter', 22000, 'snack', [cheese]),
  m('m7', 'Roti Bakar Cokelat', 20000, 'snack', [cheese]),
  m('m8', 'Nasi Goreng Kampung', 32000, 'makanan', [egg]),
  m('m9', 'Mie Goreng Telur', 28000, 'makanan', [egg]),
  m('m10', 'Kentang Goreng', 22000, 'snack', [], false),
]

/** PIN contoh per id karyawan. Ditampilkan di layar PIN selama PIN belum diganti. */
export const demoPinById: Record<string, string> = { e1: '246813', e2: '135792', e3: '864209', e4: '975318' }
const demoSalt = (i: number) => `0a1b2c3d4e5f60718293a4b5c6d7e8f${i}`

/** PIN contoh untuk karyawan ini, atau undefined bila PIN sudah diganti pemilik. */
export function demoPinHint(e: Pick<Employee, 'id' | 'pinSalt'>): string | undefined {
  const i = Number(e.id.slice(1)) - 1
  return demoPinById[e.id] && e.pinSalt === demoSalt(i) ? demoPinById[e.id] : undefined
}

/** Karyawan contoh. ownerName mengganti nama pemilik untuk akun kafe yang didaftarkan lokal. */
export async function demoEmployees(ownerName = 'Mat'): Promise<Employee[]> {
  const people: Array<[string, Employee['role']]> = [
    ['Rina', 'kasir'],
    ['Budi', 'kasir'],
    ['Sari', 'supervisor'],
    [ownerName, 'pemilik'],
  ]
  return Promise.all(
    people.map(async ([name, role], i) => {
      const id = `e${i + 1}`
      const salt = demoSalt(i)
      return { id, name, role, pinSalt: salt, pinHash: await hashPin(demoPinById[id], salt), active: true }
    }),
  )
}

export const demoOutletProfile: OutletProfile = {
  name: 'Kopi Mat',
  address: 'Jl. Contoh No. 12, Bandung',
  phone: '0812-0000-0000',
  social: 'IG @kopimat',
  email: '',
  npwp: '',
  logoUrl: null,
}

export const demoDiscounts: Discount[] = [
  { id: 'd-member', name: 'Member 10%', kind: 'percent', value: 10, scope: 'order', maxAmount: 25000, membersOnly: true, active: true, sort: 1, deleted: false },
  { id: 'd-happy', name: 'Happy hour', kind: 'amount', value: 5000, scope: 'item', maxAmount: null, membersOnly: false, active: true, sort: 2, deleted: false },
]

export const demoReceiptSettings: ReceiptSettings = {
  printLogo: true,
  header: 'Buka setiap hari 08.00-23.00',
  footer: 'Terima kasih sudah mampir!\nWi-Fi: KopiMat / ngopidulu',
  serviceOn: true,
  servicePct: 5,
  taxOn: true,
  taxType: 'PB1',
  taxPct: 10,
  priceIncludesTax: false,
  roundTo100: true,
  showCashier: true,
  showOrderType: true,
  showAddons: true,
}

const table = (id: string, name: string, area: string, sort: number): DiningTable => ({ id, name, area, sort, active: true, deleted: false })
export const demoTables: DiningTable[] = [
  ...[1, 2, 3, 4, 5, 6].map((n) => table(`t${n}`, String(n), 'Indoor', n)),
  table('t7', 'Teras 1', 'Teras', 7),
  table('t8', 'Teras 2', 'Teras', 8),
]

export const demoPaymentSettings: PaymentSettings = {
  ...defaultPaymentSettings,
  qrisLabel: 'Kopi Mat',
  edcBanks: ['BCA', 'Mandiri'],
}

/** Member contoh untuk akun demo. Statistik dihitung dari transaksi di perangkat. */
export const demoMembers: Member[] = [
  { id: 'm-rina', name: 'Rina Kartika', phone: '081355556666', email: null, birthDate: null, note: 'Oat milk, less sugar', points: 0, visitCount: 0, totalSpent: 0, lastVisitAt: null, joinedAt: '2026-11-01T09:00:00+07:00', deleted: false },
  { id: 'm-budi', name: 'Budi Santoso', phone: '081211112222', email: 'budi@contoh.id', birthDate: '1992-05-01', note: null, points: 0, visitCount: 0, totalSpent: 0, lastVisitAt: null, joinedAt: '2026-11-10T10:00:00+07:00', deleted: false },
]
