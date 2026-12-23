import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Badge, Button, Card, Dialog, Icon } from '../../components/ui'
import { DateRangePicker } from '../../components/ui/DateRangePicker'
import { AdminPageHeader } from '../../components/layout/AdminHeaderContext'
import { container } from '@/di/container'
import { roleLabel } from '@/domain/entities/employee'
import { paymentMethodLabel, type PaidOrder, type PaymentMethod } from '@/domain/entities/order'
import type { ShiftReportRow } from '@/domain/entities/report'
import { errorMessage } from '@/core/lib/result'
import { defaultOutletProfile } from '@/domain/entities/outlet-profile'
import { defaultReceiptSettings } from '@/domain/entities/receipt-settings'
import { buildReceipt } from '@/domain/receipt'
import { lineTotal } from '@/domain/usecases/calculate-totals'
import { usePrintReceipt } from '../../hooks/usePrintReceipt'
import { useSessionStore } from '../../stores/session-store'
import { formatRupiah } from '@/core/lib/money'
import { clock, isoDate, longDate } from '@/core/lib/date'
import { cn } from '@/core/lib/cn'
import { formatRangeReadable, useReportDateStore } from '../../stores/report-date-store'
import { useBilingual, useT } from '../../i18n/useT'
import { LocalOnlyNotice } from './LocalOnlyNotice'
import { useServerReport } from './useServerReport'
import { downloadXlsx } from './xlsx'

interface OrderListItem {
  id: string
  paidAt: string
  total: number
  method?: PaymentMethod | null
}

/**
 * Laporan > Laporan Pegawai:
 * - Daftar pegawai (Pegawai, Jabatan, Transaksi, Total Penjualan, Rekap Kas, Detail)
 * - Halaman Detail Pegawai dengan tab Transaksi & Rekap Kas (kartu atas & tab terkunci, hanya tabel scroll)
 * - Pop-up Detail Transaksi + Cetak Struk ulang
 */
export function EmployeeReportPage() {
  const t = useT()
  const bi = useBilingual()
  const c = container()
  const { from, to } = useReportDateStore()
  const tenantName = useSessionStore((s) => s.auth?.tenant.name ?? 'Laris')
  const { print, printing } = usePrintReceipt()

  const employeesRaw = useLiveQuery(() => c.catalog.employees(), [])
  const ordersRaw = useLiveQuery(() => c.orders.all(), [])
  const shiftsRaw = useLiveQuery(() => c.shifts.all(), [])
  const receiptSettings = useLiveQuery(() => c.catalog.receiptSettings(), []) ?? defaultReceiptSettings
  const outlet = useLiveQuery(() => c.catalog.outletProfile(), []) ?? defaultOutletProfile()

  const [selectedEmpId, setSelectedEmpId] = useState<string | null>(null)
  const [detailTab, setDetailTab] = useState<'trx' | 'rekap'>('trx')
  const [pickedOrder, setPickedOrder] = useState<PaidOrder | null>(null)
  const [detailError, setDetailError] = useState<string | null>(null)
  const range = `${from}:${to}`
  const sales = useServerReport((r) => r.employees(from, to), range)
  const serverShifts = useServerReport((r) => r.shifts(from, to), range)
  const serverOrders = useServerReport(
    (r) => (selectedEmpId ? r.employeeOrders(from, to, selectedEmpId) : Promise.resolve([])),
    `${range}:${selectedEmpId}`,
  )

  const openOrder = async (row: OrderListItem) => {
    setDetailError(null)
    try {
      // Transaksi perangkat ini dipakai langsung; dari perangkat lain diambil dari server.
      const local = (ordersRaw ?? []).find((o) => o.id === row.id)
      setPickedOrder(local ?? (await container().reports!.order(row.id)))
    } catch (e) {
      setDetailError(errorMessage(e))
    }
  }

  const rangeOrders = useMemo(
    () =>
      (ordersRaw ?? []).filter((o) => {
        const d = isoDate(new Date(o.paidAt))
        return d >= from && d <= to
      }),
    [ordersRaw, from, to],
  )

  const rangeShifts = useMemo(
    () =>
      (shiftsRaw ?? []).filter((s) => {
        const d = isoDate(new Date(s.openedAt))
        return d >= from && d <= to
      }),
    [shiftsRaw, from, to],
  )

  const employeeStats = useMemo(() => {
    const emps = employeesRaw ?? []
    return emps.map((e) => {
      const empOrders = rangeOrders.filter((o) => o.employeeId === e.id)
      const empShifts: ShiftReportRow[] = serverShifts.data
        ? serverShifts.data.filter((s) => s.employeeId === e.id)
        : rangeShifts.filter((s) => s.employeeId === e.id)
      const remote = sales.data?.find((r) => r.employeeId === e.id)
      return {
        employee: e,
        localOrders: empOrders,
        shifts: empShifts,
        trxCount: sales.data ? (remote?.trxCount ?? 0) : empOrders.length,
        totalSales: sales.data ? (remote?.totalSales ?? 0) : empOrders.reduce((s, o) => s + o.total, 0),
        recapCount: empShifts.filter((s) => s.closedAt !== null).length,
      }
    })
  }, [employeesRaw, rangeOrders, rangeShifts, sales.data, serverShifts.data])

  const selected = useMemo(
    () => (selectedEmpId ? employeeStats.find((s) => s.employee.id === selectedEmpId) ?? null : null),
    [selectedEmpId, employeeStats],
  )

  const handleExportList = () => {
    downloadXlsx(
      `laporan-pegawai_${from}_${to}.xlsx`,
      'Laporan Pegawai',
      ['Pegawai', 'Jabatan', 'Transaksi', 'Total Penjualan', 'Rekap Kas'],
      employeeStats.map((s) => [s.employee.name, roleLabel[s.employee.role], s.trxCount, s.totalSales, s.recapCount]),
    )
  }

  const reprint = async (order: PaidOrder) => {
    await print(buildReceipt(order, receiptSettings, outlet))
  }

  // Halaman Detail Pegawai
  if (selected) {
    const { employee, localOrders, shifts, trxCount, totalSales, recapCount } = selected
    const orders: OrderListItem[] = serverOrders.data
      ? serverOrders.data.map((o) => ({ id: o.id, paidAt: o.paidAt, total: o.total, method: o.paymentMethod as PaymentMethod | null }))
      : localOrders.map((o) => ({ id: o.id, paidAt: o.paidAt, total: o.total, method: o.payments[0]?.method }))
    return (
      <div className="mx-auto flex max-w-[1200px] flex-col gap-2.5 md:h-[calc(100dvh-56px-28px)] md:overflow-hidden lg:h-[calc(100dvh-64px-48px)] lg:gap-3.5">
        <AdminPageHeader
          title={`${t('nav.repEmployee')} · ${employee.name}`}
          subtitle={`${bi('Detail transaksi dan rekap kas periode', 'Transactions & cash recap details for')} ${formatRangeReadable(from, to)}`}
          actions={
            <>
              <DateRangePicker compact />
              <Button variant="secondary" size="sm" onClick={() => setSelectedEmpId(null)}>
                <Icon name="back" size={15} /> {bi('Daftar Pegawai', 'Staff List')}
              </Button>
            </>
          }
        />

        {/* Kartu Ringkasan Pegawai (terkunci di atas) */}
        <Card className="flex flex-none flex-wrap items-center justify-between gap-4 p-4">
          <div className="flex items-center gap-3">
            <span className="flex size-11 items-center justify-center rounded-full bg-core-soft text-sm font-extrabold text-core">
              {employee.name.slice(0, 2).toUpperCase()}
            </span>
            <div>
              <div className="text-sm font-extrabold text-ink">{employee.name}</div>
              <div className="text-xs text-ink-muted">{t(`role.${employee.role}`)}</div>
            </div>
          </div>
          <div className="flex items-center gap-6 text-xs">
            <div>
              <div className="text-ink-muted">{bi('Jabatan', 'Role')}</div>
              <div className="mt-0.5 font-extrabold text-ink">{t(`role.${employee.role}`)}</div>
            </div>
            <div>
              <div className="text-ink-muted">{bi('Total Penjualan', 'Total Sales')}</div>
              <div className="mt-0.5 font-extrabold text-brand">{formatRupiah(totalSales)}</div>
            </div>
          </div>
        </Card>

        {/* Sub-tab Transaksi / Rekap Kas (terkunci di atas) */}
        <div className="flex flex-none items-center gap-5 border-b border-line text-xs font-extrabold">
          <button
            type="button"
            onClick={() => setDetailTab('trx')}
            className={cn(
              'cursor-pointer border-0 border-b-2 bg-transparent pb-2.5 transition',
              detailTab === 'trx' ? 'border-brand text-brand' : 'border-transparent text-ink-muted hover:text-ink',
            )}
          >
            {bi('Transaksi', 'Transactions')} ({trxCount})
          </button>
          <button
            type="button"
            onClick={() => setDetailTab('rekap')}
            className={cn(
              'cursor-pointer border-0 border-b-2 bg-transparent pb-2.5 transition',
              detailTab === 'rekap' ? 'border-brand text-brand' : 'border-transparent text-ink-muted hover:text-ink',
            )}
          >
            {t('nav.rekap')} ({recapCount})
          </button>
        </div>

        <LocalOnlyNotice show={sales.failed || serverOrders.failed || serverShifts.failed} />
        {detailError && <div role="alert" className="flex-none text-xs font-semibold text-danger">{detailError}</div>}

        {/* Tabel (hanya bagian ini yang di-scroll) */}
        <Card className="scroll-touch min-h-0 flex-1 overflow-auto p-0">
          {detailTab === 'trx' ? (
            <table className="w-full min-w-[640px] border-collapse text-sm">
              <thead className="sticky top-0 z-10 bg-page">
                <tr className="border-b border-line text-left text-xs text-ink-muted">
                  <th className="px-4 py-3 font-bold">{bi('Tanggal & Waktu', 'Date & Time')}</th>
                  <th className="px-3 py-3 font-bold">Outlet</th>
                  <th className="px-3 py-3 text-right font-bold">{bi('Nilai Transaksi', 'Order Total')}</th>
                  <th className="px-3 py-3 font-bold">{t('common.status')}</th>
                  <th className="px-4 py-3 text-right font-bold">{t('common.actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line-soft">
                {orders.map((o) => {
                  const dt = new Date(o.paidAt)
                  const method = o.method
                  return (
                    <tr key={o.id}>
                      <td className="px-4 py-3 font-semibold text-ink">
                        {longDate(dt)}, {clock(dt)}
                      </td>
                      <td className="px-3 py-3 text-ink-soft">{tenantName}</td>
                      <td className="px-3 py-3 text-right font-bold text-ink">{formatRupiah(o.total)}</td>
                      <td className="px-3 py-3 text-ink-soft">
                        Kasir{method ? ` (${paymentMethodLabel[method]})` : ''}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Button variant="secondary" size="sm" onClick={() => void openOrder(o)}>
                          Detail
                        </Button>
                      </td>
                    </tr>
                  )
                })}
                {orders.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-4 py-10 text-center text-sm text-ink-muted">
                      Belum ada transaksi oleh {employee.name} pada periode ini.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          ) : (
            <table className="w-full min-w-[640px] border-collapse text-sm">
              <thead className="sticky top-0 z-10 bg-page">
                <tr className="border-b border-line text-left text-xs text-ink-muted">
                  <th className="px-4 py-3 font-bold">{bi('Tanggal Shift', 'Shift Date')}</th>
                  <th className="px-3 py-3 text-right font-bold">{bi('Modal Awal', 'Opening Cash')}</th>
                  <th className="px-3 py-3 text-right font-bold">{bi('Seharusnya', 'Expected')}</th>
                  <th className="px-3 py-3 text-right font-bold">{bi('Fisik Laci', 'Counted')}</th>
                  <th className="px-4 py-3 text-right font-bold">{bi('Selisih', 'Variance')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line-soft">
                {shifts.map((sh) => {
                  const openDt = new Date(sh.openedAt)
                  const closeDt = sh.closedAt ? new Date(sh.closedAt) : null
                  const diff = sh.difference
                  return (
                    <tr key={sh.id}>
                      <td className="px-4 py-3 font-bold text-ink">
                        {longDate(openDt)} · {clock(openDt)}
                        {closeDt ? `–${clock(closeDt)}` : ' (Aktif)'}
                      </td>
                      <td className="px-3 py-3 text-right text-ink-soft">{formatRupiah(sh.openingCash)}</td>
                      <td className="px-3 py-3 text-right text-ink-soft">
                        {sh.expectedCash !== null ? formatRupiah(sh.expectedCash) : '—'}
                      </td>
                      <td className="px-3 py-3 text-right font-bold text-ink">
                        {sh.closingCash !== null ? formatRupiah(sh.closingCash) : '—'}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {diff === null ? (
                          <Badge tone="neutral">Shift berjalan</Badge>
                        ) : diff === 0 ? (
                          <Badge tone="success">Pas (Rp0)</Badge>
                        ) : diff > 0 ? (
                          <Badge tone="brand">+{formatRupiah(diff)}</Badge>
                        ) : (
                          <Badge tone="danger">−{formatRupiah(Math.abs(diff))}</Badge>
                        )}
                      </td>
                    </tr>
                  )
                })}
                {shifts.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-4 py-10 text-center text-sm text-ink-muted">
                      Belum ada catatan rekap kas pada periode ini.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          )}
        </Card>

        {/* Pop-up Detail Transaksi */}
        <Dialog
          open={!!pickedOrder}
          onClose={() => setPickedOrder(null)}
          title="Detail Transaksi"
          className="max-w-[460px]"
        >
          {pickedOrder && (
            <div className="flex flex-col gap-3.5 text-xs">
              <div className="border-b border-line-soft pb-2.5 text-center">
                <div className="text-base font-extrabold text-ink">{outlet.name || tenantName}</div>
                {(outlet.address || outlet.phone) && (
                  <div className="mt-0.5 text-ink-muted">
                    {[outlet.address, outlet.phone].filter(Boolean).join(' · ')}
                  </div>
                )}
              </div>
              <div className="space-y-1">
                <div className="font-extrabold text-ink">Detail Pembelian</div>
                <div className="flex justify-between text-ink-muted">
                  <span className="font-mono">{pickedOrder.number}</span>
                  <span>
                    {longDate(new Date(pickedOrder.paidAt))}, {clock(new Date(pickedOrder.paidAt))}
                  </span>
                </div>
                <div className="flex justify-between text-ink-muted">
                  <span>Kasir {pickedOrder.employeeName}</span>
                  <span className="font-bold text-success">
                    Lunas · {pickedOrder.payments[0] ? paymentMethodLabel[pickedOrder.payments[0].method] : '-'}
                  </span>
                </div>
              </div>
              <div className="divide-y divide-line-soft border-y border-line-soft">
                {pickedOrder.lines.map((it) => (
                  <div key={it.id} className="flex justify-between gap-2 py-2">
                    <div className="min-w-0">
                      <div className="font-bold text-ink">{it.name}</div>
                      <div className="text-ink-muted">
                        {it.qty} × {formatRupiah(it.unitPrice)}
                      </div>
                    </div>
                    <div className="flex-none font-bold text-ink">{formatRupiah(lineTotal(it))}</div>
                  </div>
                ))}
              </div>
              <div className="space-y-1">
                <div className="flex justify-between text-ink-soft">
                  <span>Subtotal</span>
                  <span>{formatRupiah(pickedOrder.subtotal + pickedOrder.discount + (pickedOrder.pointsDiscount ?? 0))}</span>
                </div>
                {pickedOrder.discount > 0 && (
                  <div className="flex justify-between font-semibold text-success">
                    <span>Diskon</span>
                    <span>−{formatRupiah(pickedOrder.discount)}</span>
                  </div>
                )}
                {!!pickedOrder.pointsDiscount && (
                  <div className="flex justify-between font-semibold text-success">
                    <span>Tukar {pickedOrder.pointsRedeemed} poin</span>
                    <span>−{formatRupiah(pickedOrder.pointsDiscount)}</span>
                  </div>
                )}
                {pickedOrder.serviceCharge + (pickedOrder.taxIncluded ? 0 : pickedOrder.tax) > 0 && (
                  <div className="flex justify-between text-ink-soft">
                    <span>Service &amp; Pajak</span>
                    <span>{formatRupiah(pickedOrder.serviceCharge + (pickedOrder.taxIncluded ? 0 : pickedOrder.tax))}</span>
                  </div>
                )}
                <div className="flex justify-between pt-1 text-sm font-extrabold text-ink">
                  <span>Total</span>
                  <span>{formatRupiah(pickedOrder.total)}</span>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button variant="secondary" size="md" loading={printing} onClick={() => void reprint(pickedOrder)}>
                  <Icon name="printer" size={15} /> Cetak Struk
                </Button>
                <Button size="md" onClick={() => setPickedOrder(null)}>
                  Tutup
                </Button>
              </div>
            </div>
          )}
        </Dialog>
      </div>
    )
  }

  // Halaman Daftar Pegawai
  return (
    <div className="mx-auto flex max-w-[1200px] flex-col gap-2.5 md:h-[calc(100dvh-56px-28px)] md:overflow-hidden lg:h-[calc(100dvh-64px-48px)] lg:gap-3.5">
      <AdminPageHeader
        title={t('nav.repEmployee')}
        subtitle={`${formatRangeReadable(from, to)} · ${bi('Ringkasan transaksi, total penjualan, dan rekap kas per pegawai.', 'Summary of transactions, total sales, and cash recaps per staff member.')}`}
        actions={
          <>
            <DateRangePicker compact />
            <Button variant="secondary" size="sm" onClick={handleExportList} disabled={employeeStats.length === 0}>
              <Icon name="download" size={15} /> Export
            </Button>
          </>
        }
      />

      <LocalOnlyNotice show={sales.failed || serverShifts.failed} />

      <Card className="scroll-touch min-h-0 flex-1 overflow-auto p-0">
        <table className="w-full min-w-[660px] border-collapse text-sm">
          <thead className="sticky top-0 z-10 bg-page">
            <tr className="border-b border-line text-left text-xs text-ink-muted">
              <th className="px-4 py-3 font-bold">{bi('Pegawai', 'Staff')}</th>
              <th className="px-3 py-3 font-bold">{bi('Jabatan', 'Role')}</th>
              <th className="px-3 py-3 text-right font-bold">{bi('Transaksi', 'Orders')}</th>
              <th className="px-3 py-3 text-right font-bold">{bi('Total Penjualan', 'Total Sales')}</th>
              <th className="px-3 py-3 text-right font-bold">{t('nav.rekap')}</th>
              <th className="px-4 py-3 text-right font-bold">{t('common.actions')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line-soft">
            {employeeStats.map((s) => (
              <tr key={s.employee.id}>
                <td className="px-4 py-3">
                  <div className="font-bold text-ink">{s.employee.name}</div>
                  <div className="text-xs text-ink-muted">{t(`role.${s.employee.role}`)}</div>
                </td>
                <td className="px-3 py-3 text-ink-soft">{t(`role.${s.employee.role}`)}</td>
                <td className="px-3 py-3 text-right font-semibold text-ink">{s.trxCount}</td>
                <td className="px-3 py-3 text-right font-bold text-ink">{formatRupiah(s.totalSales)}</td>
                <td className="px-3 py-3 text-right text-ink-soft">{s.recapCount}</td>
                <td className="px-4 py-3 text-right">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setSelectedEmpId(s.employee.id)
                      setDetailTab('trx')
                    }}
                  >
                    Detail
                  </Button>
                </td>
              </tr>
            ))}
            {employeeStats.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-sm text-ink-muted">
                  Belum ada data pegawai.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </Card>
    </div>
  )
}
