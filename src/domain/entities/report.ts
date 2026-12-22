import type { Role } from './employee'

/** Laporan dari server: mencakup semua perangkat, order batal tidak dihitung. */
export interface ProductReportRow {
  menuItemId: string | null
  /** true = gabungan semua item custom. */
  isManual: boolean
  name: string
  categoryId: string | null
  categoryName: string | null
  sold: number
  gross: number
  service: number
  tax: number
  sales: number
}

export interface TaxReportServerRow {
  name: string
  pct: number
  included: boolean
  isService: boolean
  orderCount: number
  amount: number
}

export interface EmployeeReportRow {
  employeeId: string | null
  trxCount: number
  totalSales: number
}

export interface ShiftReportRow {
  id: string
  employeeId: string
  openedAt: string
  closedAt: string | null
  openingCash: number
  closingCash: number | null
  expectedCash: number | null
  difference: number | null
}

export interface AttendanceReportItem {
  id: string
  employeeId: string
  employeeName: string
  role: Role
  businessDate: string
  clockInAt: string
  clockOutAt: string | null
}
