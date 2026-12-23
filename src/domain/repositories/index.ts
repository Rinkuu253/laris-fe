/**
 * Port (antarmuka) yang dipakai use case. Implementasinya di src/data,
 * dirangkai di src/di/container.ts. Lapisan domain tidak tahu Axios atau Dexie.
 */
import type { AuthSession, LoginInput, OnboardingStatus, RegisterInput } from '../entities/auth'
import type { Device, DeviceRegistration, RegisterDeviceInput } from '../entities/device'
import type { EmployeeSession, PublicConfig } from '../entities/employee-session'
import type { Employee, EmployeeInput, OwnerSetupInput } from '../entities/employee'
import type { AddonGroup, AddonGroupInput, Category, CategoryInput, MenuItem, MenuItemInput, SharedAddon, SharedAddonInput } from '../entities/menu'
import type { Discount, DiscountInput } from '../entities/discount'
import type { OutletProfile } from '../entities/outlet-profile'
import type { PaidOrder } from '../entities/order'
import type { ReceiptSettings } from '../entities/receipt-settings'
import type { Shift } from '../entities/shift'
import type { TaxRule, TaxRuleSave } from '../entities/tax'
import type { OutboxEntry, PullResult, PushResult } from '../entities/sync'
import type { DashboardSummary } from '../entities/dashboard'
import type { DiningTable, TableInput } from '../entities/table'
import type { PaymentSettings } from '../entities/payment-settings'
import type { TransactionDetail, TransactionPage, TransactionRow } from '../entities/transaction'
import type { AttendanceReportItem, EmployeeReportRow, ProductReportRow, ShiftReportRow, TaxReportServerRow } from '../entities/report'
import type { Member, MemberDetail, MemberInput, MemberSettings } from '../entities/member'

export interface AuthRepository {
  login(input: LoginInput): Promise<AuthSession>
  register(input: RegisterInput): Promise<AuthSession>
  logout(refreshToken: string): Promise<void>
  /** Onboarding pemilik setelah daftar (token pemilik). */
  onboardingStatus(): Promise<OnboardingStatus>
  /** Buat atau ganti karyawan berperan pemilik beserta PIN-nya. */
  setOwnerPin(input: OwnerSetupInput): Promise<Employee>
  completeOnboarding(): Promise<{ onboardedAt: string }>
  /** GET /config tanpa login: pendaftaran dibuka atau tidak, dan batas per akun. */
  publicConfig(): Promise<PublicConfig>
}

/**
 * Sesi karyawan di server (hanya mode server). PIN tetap dicek di perangkat; ini mencatat
 * "karyawan X sedang bertugas di perangkat ini" supaya satu karyawan tidak aktif di dua perangkat.
 */
export interface EmployeeSessionGateway {
  /** 409 EMPLOYEE_SESSION_ACTIVE bila karyawan masih aktif di perangkat lain (kecuali force). */
  start(input: { employeeId: string; startedAt?: string; force?: boolean }): Promise<EmployeeSession>
  heartbeat(id: string): Promise<EmployeeSession>
  end(id: string): Promise<void>
  /** Token pemilik: sesi aktif semua karyawan. */
  listActive(): Promise<EmployeeSession[]>
  /** Token pemilik: keluarkan karyawan dari perangkatnya. */
  endByOwner(id: string): Promise<void>
}

export interface DeviceRepository {
  register(input: RegisterDeviceInput): Promise<DeviceRegistration>
  list(): Promise<Device[]>
  /** Cabut perangkat: token-nya tidak bisa sinkron lagi. */
  revoke(id: string): Promise<void>
}

/** Data master yang dibaca kasir dari salinan lokal. */
export interface CatalogRepository {
  categories(): Promise<Category[]>
  menuItems(): Promise<MenuItem[]>
  employees(): Promise<Employee[]>
  receiptSettings(): Promise<ReceiptSettings>
  tables(): Promise<DiningTable[]>
  paymentSettings(): Promise<PaymentSettings>
  outletProfile(): Promise<OutletProfile>
  sharedAddons(): Promise<SharedAddon[]>
  addonGroups(): Promise<AddonGroup[]>
  discounts(): Promise<Discount[]>
  /** Menimpa salinan lokal dengan hasil tarik dari server. */
  applyPull(result: PullResult): Promise<void>
}

/** Salinan member di perangkat: dicari kasir saat offline, member baru menunggu di outbox. */
export interface MemberRepository {
  list(): Promise<Member[]>
  settings(): Promise<MemberSettings>
  findByPhone(phone: string): Promise<Member | undefined>
  /** Simpan member baru + entri outbox member.created dalam satu transaksi. */
  register(member: Member, outbox: OutboxEntry): Promise<void>
}

export interface OrderRepository {
  /** Satu transaksi atomik: order paid + entri outbox. Gagal satu, gagal semua. */
  savePaid(order: PaidOrder, outbox: OutboxEntry): Promise<void>
  recent(limit: number): Promise<PaidOrder[]>
  all(): Promise<PaidOrder[]>
  byShift(shiftId: string): Promise<PaidOrder[]>
  nextSequence(deviceCode: string, date: string): Promise<number>
  /** Naikkan penghitung nomor struk ke urutan terakhir di server; tidak pernah menurunkan. */
  raiseSequences(deviceCode: string, sequences: { date: string; seq: number }[]): Promise<void>
  /** Samakan nomor struk lokal dengan nomor pengganti dari server. */
  renumber(orders: { id: string; number: string }[]): Promise<void>
  markSynced(orderIds: string[]): Promise<void>
  /** Tandai order lokal batal (void dari area kelola atau perangkat lain). */
  markVoided(voids: { orderId: string; voidedAt: string; reason: string }[]): Promise<void>
}

export interface ShiftRepository {
  current(deviceId: string): Promise<Shift | null>
  all(): Promise<Shift[]>
  open(shift: Shift, outbox: OutboxEntry): Promise<void>
  updateOpeningCash(shiftId: string, openingCash: number): Promise<void>
  /** Bila modal shift terbuka berbeda dari yang terkirim, simpan entri antrean buatan `build`. */
  commitOpeningCash(shiftId: string, build: (shift: Shift) => OutboxEntry): Promise<void>
  close(shift: Shift, outbox: OutboxEntry): Promise<void>
}

export interface OutboxRepository {
  due(now: number, limit: number): Promise<OutboxEntry[]>
  add(entry: OutboxEntry): Promise<void>
  unsent(): Promise<OutboxEntry[]>
  pendingCount(): Promise<number>
  oldestPendingAt(): Promise<string | null>
  update(entries: OutboxEntry[]): Promise<void>
  /** Kembalikan ke antrean entri yang tercatat terkirim padahal ditolak server. */
  requeueSent(ids: string[]): Promise<void>
  /** Kembalikan semua entri yang ditolak ke antrean untuk dicoba lagi. */
  requeueFailed(): Promise<void>
}

export interface SyncGateway {
  pull(since: string | null): Promise<PullResult>
  push(entries: OutboxEntry[]): Promise<PushResult[]>
}

/** Laporan lintas perangkat. Hanya ada di mode server. */
export interface ReportRepository {
  products(from: string, to: string): Promise<ProductReportRow[]>
  taxes(from: string, to: string): Promise<TaxReportServerRow[]>
  employees(from: string, to: string): Promise<EmployeeReportRow[]>
  shifts(from: string, to: string): Promise<ShiftReportRow[]>
  attendances(from: string, to: string): Promise<AttendanceReportItem[]>
  /** Transaksi satu pegawai (tanpa yang batal), terbaru dulu. */
  employeeOrders(from: string, to: string, employeeId: string): Promise<TransactionRow[]>
  /** Satu transaksi lengkap, untuk dilihat dan dicetak ulang. */
  order(id: string): Promise<PaidOrder>
}

export interface AdminRepository {
  dashboard(from: string, to: string): Promise<DashboardSummary>
  /** Transaksi di server per hari bisnis (YYYY-MM-DD), terbaru dulu. */
  transactions(from: string, to: string, page: number): Promise<TransactionPage>
  transactionDetail(id: string): Promise<TransactionDetail>
  /** Void: alasan wajib, approvedBy = karyawan pemilik/supervisor yang masuk area kelola dengan PIN. */
  voidTransaction(id: string, input: { reason: string; approvedBy: string }): Promise<TransactionDetail>
  employees(): Promise<Employee[]>
  createEmployee(input: EmployeeInput): Promise<Employee>
  updateEmployee(id: string, patch: Partial<EmployeeInput> & { active?: boolean }): Promise<Employee>
  receiptSettings(): Promise<ReceiptSettings>
  saveReceiptSettings(s: ReceiptSettings): Promise<ReceiptSettings>
  /** Master data menu. Sampai ke kasir saat sinkron (tarik) berikutnya. */
  categories(): Promise<Category[]>
  createCategory(input: CategoryInput): Promise<Category>
  updateCategory(id: string, patch: Partial<CategoryInput>): Promise<Category>
  deleteCategory(id: string): Promise<void>
  menuItems(): Promise<MenuItem[]>
  createMenuItem(input: MenuItemInput): Promise<MenuItem>
  updateMenuItem(id: string, patch: Partial<MenuItemInput>): Promise<MenuItem>
  deleteMenuItem(id: string): Promise<void>
  /** Meja dine-in. */
  tables(): Promise<DiningTable[]>
  createTable(input: TableInput): Promise<DiningTable>
  updateTable(id: string, patch: Partial<TableInput> & { sort?: number }): Promise<DiningTable>
  deleteTable(id: string): Promise<void>
  /** Metode bayar, bank EDC, dan kanal ojol yang tampil di kasir. */
  paymentSettings(): Promise<PaymentSettings>
  /** Jumlah open bill yang belum dibayar di server; null di mode lokal (hanya ada di perangkat). */
  openBillCount(): Promise<number | null>
  savePaymentSettings(s: PaymentSettings): Promise<PaymentSettings>
  /** Aturan pajak & biaya layanan. Kasir menerimanya lewat tarik data. */
  taxRules(): Promise<TaxRule[]>
  createTaxRule(input: TaxRuleSave): Promise<TaxRule>
  updateTaxRule(id: string, patch: Partial<TaxRuleSave>): Promise<TaxRule>
  deleteTaxRule(id: string): Promise<void>
  /** Profil outlet: nama, alamat, kontak, NPWP, logo. Nama ikut mengganti nama kafe. */
  outletProfile(): Promise<OutletProfile>
  saveOutletProfile(p: OutletProfile): Promise<OutletProfile>
  /** Unggah logo (PNG/JPEG/WebP maks 512 KB); profil langsung memakai logo baru. */
  uploadLogo(file: File): Promise<string>
  /** Add-on bersama, dipasang ke menu lewat MenuItemInput.addonIds. */
  sharedAddons(): Promise<SharedAddon[]>
  createSharedAddon(input: SharedAddonInput): Promise<SharedAddon>
  updateSharedAddon(id: string, patch: Partial<SharedAddonInput> & { sort?: number }): Promise<SharedAddon>
  deleteSharedAddon(id: string): Promise<void>
  /** Kategori add-on (wajib/opsional, pilih satu/lebih), dipasang lewat MenuItemInput.addonGroupIds. */
  addonGroups(): Promise<AddonGroup[]>
  createAddonGroup(input: AddonGroupInput): Promise<AddonGroup>
  updateAddonGroup(id: string, patch: Partial<AddonGroupInput> & { sort?: number }): Promise<AddonGroup>
  deleteAddonGroup(id: string): Promise<void>
  /** Master diskon yang bisa dipilih kasir. */
  discounts(): Promise<Discount[]>
  createDiscount(input: DiscountInput): Promise<Discount>
  updateDiscount(id: string, patch: Partial<DiscountInput>): Promise<Discount>
  deleteDiscount(id: string): Promise<void>
  /** Member pelanggan (opsional di setiap transaksi). */
  members(q?: string): Promise<Member[]>
  memberDetail(id: string): Promise<MemberDetail>
  createMember(input: MemberInput): Promise<Member>
  updateMember(id: string, patch: Partial<MemberInput>): Promise<Member>
  deleteMember(id: string): Promise<void>
  memberSettings(): Promise<MemberSettings>
  saveMemberSettings(s: MemberSettings): Promise<MemberSettings>
}
