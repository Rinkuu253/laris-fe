import { createBrowserRouter } from 'react-router-dom'
import { HomeRedirect, RequireCashier, RequireDevice, RequireOnboarding, RequireOwner } from './guards'
import { LoginPage } from '../features/auth/LoginPage'
import { OnboardingPage } from '../features/onboarding/OnboardingPage'
import { PinPage } from '../features/pin/PinPage'
import { PosPage } from '../features/pos/PosPage'
import { PaymentPage } from '../features/payment/PaymentPage'
import { LegalPage } from '../features/legal/LegalPage'
import { OwnerLayout } from '../components/layout/OwnerLayout'
import { NotFound } from './NotFound'

export const router = createBrowserRouter([
  { path: '/', element: <HomeRedirect /> },
  { path: '/masuk', element: <LoginPage /> },
  { path: '/undangan/:token', lazy: () => import('../features/invitations/AcceptInvitePage').then((m) => ({ Component: m.AcceptInvitePage })) },
  { path: '/mulai', element: <RequireOnboarding><OnboardingPage /></RequireOnboarding> },
  { path: '/legal/syarat', element: <LegalPage tab="syarat" /> },
  { path: '/legal/privasi', element: <LegalPage tab="privasi" /> },
  { path: '/pin', element: <RequireDevice><PinPage /></RequireDevice> },
  { path: '/kasir', element: <RequireCashier><PosPage /></RequireCashier> },
  { path: '/kasir/bayar', element: <RequireCashier><PaymentPage /></RequireCashier> },
  {
    path: '/admin',
    element: <RequireOwner><OwnerLayout /></RequireOwner>,
    children: [
      // Halaman kelola dimuat terpisah agar layar kasir tetap ringan.
      { index: true, lazy: () => import('../features/dashboard/DashboardPage').then((m) => ({ Component: m.DashboardPage })) },
      { path: 'rekap', lazy: () => import('../features/settings/CashRecapPage').then((m) => ({ Component: m.CashRecapPage })) },
      { path: 'laporan/kategori', lazy: () => import('../features/reports/CategorySalesReportPage').then((m) => ({ Component: m.CategorySalesReportPage })) },
      { path: 'laporan/produk', lazy: () => import('../features/reports/ProductSalesReportPage').then((m) => ({ Component: m.ProductSalesReportPage })) },
      { path: 'laporan/pajak', lazy: () => import('../features/reports/TaxReportPage').then((m) => ({ Component: m.TaxReportPage })) },
      { path: 'laporan/pegawai', lazy: () => import('../features/reports/EmployeeReportPage').then((m) => ({ Component: m.EmployeeReportPage })) },
      { path: 'transaksi', lazy: () => import('../features/reports/TransactionsPage').then((m) => ({ Component: m.TransactionsPage })) },
      { path: 'laporan/absensi', lazy: () => import('../features/reports/AttendanceReportPage').then((m) => ({ Component: m.AttendanceReportPage })) },
      { path: 'menu', lazy: () => import('../features/settings/MenuPage').then((m) => ({ Component: m.MenuPage })) },
      { path: 'addon', lazy: () => import('../features/settings/AddonsPage').then((m) => ({ Component: m.AddonsPage })) },
      { path: 'diskon', lazy: () => import('../features/settings/DiscountsPage').then((m) => ({ Component: m.DiscountsPage })) },
      { path: 'pajak', lazy: () => import('../features/settings/TaxSettingsPage').then((m) => ({ Component: m.TaxSettingsPage })) },
      { path: 'member', lazy: () => import('../features/settings/MembersPage').then((m) => ({ Component: m.MembersPage })) },
      { path: 'outlet', lazy: () => import('../features/settings/OutletProfilePage').then((m) => ({ Component: m.OutletProfilePage })) },
      { path: 'meja', lazy: () => import('../features/settings/TablesPage').then((m) => ({ Component: m.TablesPage })) },
      { path: 'pembayaran', lazy: () => import('../features/settings/PaymentSettingsPage').then((m) => ({ Component: m.PaymentSettingsPage })) },
      { path: 'perangkat', lazy: () => import('../features/settings/DevicesPage').then((m) => ({ Component: m.DevicesPage })) },
      { path: 'karyawan', lazy: () => import('../features/settings/EmployeesPage').then((m) => ({ Component: m.EmployeesPage })) },
      { path: 'undangan', lazy: () => import('../features/invitations/InvitationsPage').then((m) => ({ Component: m.InvitationsPage })) },
      { path: 'struk', lazy: () => import('../features/settings/ReceiptSettingsPage').then((m) => ({ Component: m.ReceiptSettingsPage })) },
    ],
  },
  { path: '*', element: <NotFound /> },
])
