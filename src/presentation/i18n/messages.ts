/**
 * Teks antarmuka area pemilik dalam dua bahasa. Bahasa Indonesia adalah sumber.
 * Tambah kunci baru di `id` dulu; TypeScript memastikan `en` lengkap.
 */
const id = {
  'nav.summary': 'Ringkasan',
  'nav.menu': 'Menu',
  'nav.employees': 'Karyawan dan PIN',
  'nav.receipt': 'Struk dan printer',
  'nav.section.manage': 'Kelola',
  'nav.openCashier': 'Buka kasir',
  'nav.openCashierHint': 'Layar transaksi',
  'nav.terms': 'Syarat',
  'nav.privacy': 'Privasi',
  'crumb.admin': 'Dashboard',
  'top.language': 'Bahasa',
  'top.theme': 'Tema',
  'top.theme.light': 'Terang',
  'top.theme.dark': 'Gelap',
  'top.theme.system': 'Ikuti perangkat',
  'top.account': 'Akun',
  'top.signedInAs': 'Masuk dengan PIN',
  'top.cafeAccount': 'Akun kafe',
  'top.lock': 'Kunci dan ganti pengguna',
  'top.logout': 'Keluar dari akun kafe',
  'top.logoutHint': 'Perangkat perlu login email lagi',
  'role.pemilik': 'Pemilik',
  'role.supervisor': 'Supervisor',
  'role.kasir': 'Kasir',
}
export type MessageKey = keyof typeof id

const en: Record<MessageKey, string> = {
  'nav.summary': 'Overview',
  'nav.menu': 'Menu',
  'nav.employees': 'Staff and PINs',
  'nav.receipt': 'Receipt and printer',
  'nav.section.manage': 'Manage',
  'nav.openCashier': 'Open cashier',
  'nav.openCashierHint': 'Sales screen',
  'nav.terms': 'Terms',
  'nav.privacy': 'Privacy',
  'crumb.admin': 'Dashboard',
  'top.language': 'Language',
  'top.theme': 'Theme',
  'top.theme.light': 'Light',
  'top.theme.dark': 'Dark',
  'top.theme.system': 'Match device',
  'top.account': 'Account',
  'top.signedInAs': 'Signed in with PIN',
  'top.cafeAccount': 'Café account',
  'top.lock': 'Lock and switch user',
  'top.logout': 'Sign out of café account',
  'top.logoutHint': 'This device will need email login again',
  'role.pemilik': 'Owner',
  'role.supervisor': 'Supervisor',
  'role.kasir': 'Cashier',
}

export const messages = { id, en }
