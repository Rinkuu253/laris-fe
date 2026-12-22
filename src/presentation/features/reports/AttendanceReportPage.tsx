import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Badge, Button, Card, Icon } from '../../components/ui'
import { DateRangePicker } from '../../components/ui/DateRangePicker'
import { AdminPageHeader } from '../../components/layout/AdminHeaderContext'
import { container } from '@/di/container'
import { roleLabel } from '@/domain/entities/employee'
import {
  attendanceDurationSec,
  formatDurationSec,
  fromPulledAttendance,
  useAttendanceStore,
  type AttendanceRecord,
} from '../../stores/attendance-store'
import { useSessionStore } from '../../stores/session-store'
import { formatRangeReadable, parseIsoLocal, useReportDateStore } from '../../stores/report-date-store'
import { useBilingual, useT } from '../../i18n/useT'
import { LocalOnlyNotice } from './LocalOnlyNotice'
import { useServerReport } from './useServerReport'
import { downloadXlsx } from './xlsx'

const DAY_NAMES_ID = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu']
const MONTHS_FULL_ID = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember']

function formatLongDateFromIso(iso: string): string {
  const d = parseIsoLocal(iso)
  return `${DAY_NAMES_ID[d.getDay()]}, ${d.getDate()} ${MONTHS_FULL_ID[d.getMonth()]} ${d.getFullYear()}`
}

interface AttendanceLogRow {
  id: string
  type: 'Masuk' | 'Pulang'
  timeText: string
  durationText: string
  highlight: boolean
}

function buildLogRows(recs: AttendanceRecord[]): AttendanceLogRow[] {
  const rows: AttendanceLogRow[] = []
  const sorted = [...recs].sort((a, b) => (b.date + b.clockIn).localeCompare(a.date + a.clockIn))
  for (const r of sorted) {
    const dateLabel = formatLongDateFromIso(r.date)
    if (r.clockOut) {
      rows.push({
        id: `${r.id}-out`,
        type: 'Pulang',
        timeText: `${dateLabel}, ${r.clockOut}`,
        durationText: formatDurationSec(attendanceDurationSec(r)),
        highlight: true,
      })
    }
    rows.push({
      id: `${r.id}-in`,
      type: 'Masuk',
      timeText: `${dateLabel}, ${r.clockIn}`,
      durationText: r.clockOut ? '-' : 'Sedang bertugas',
      highlight: !r.clockOut,
    })
  }
  return rows
}

/**
 * Laporan > Laporan Absensi (tanpa swafoto & tanpa kolom Catatan):
 * - Daftar pegawai: Nama Pegawai, Hak Akses, Total Kehadiran, Total Waktu, Detail
 * - Halaman Detail: kartu atas terkunci (profil + Total Waktu dinamis + DateRangePicker),
 *   hanya tabel absen (Absen, Waktu, Durasi Waktu) yang di-scroll!
 */
export function AttendanceReportPage() {
  const t = useT()
  const bi = useBilingual()
  const c = container()
  const { from, to } = useReportDateStore()
  const tenantName = useSessionStore((s) => s.auth?.tenant.name ?? 'Laris')
  const localRecords = useAttendanceStore((s) => s.records)
  const server = useServerReport((r) => r.attendances(from, to), `${from}:${to}`)
  const records = useMemo(() => server.data?.map(fromPulledAttendance) ?? localRecords, [server.data, localRecords])
  const employeesRaw = useLiveQuery(() => c.catalog.employees(), [])

  const [selectedEmpId, setSelectedEmpId] = useState<string | null>(null)

  const rangeRecords = useMemo(
    () => records.filter((r) => r.date >= from && r.date <= to),
    [records, from, to],
  )

  const employeeSummaries = useMemo(() => {
    const emps = employeesRaw ?? []
    return emps.map((e) => {
      const empRecs = rangeRecords.filter((r) => r.employeeId === e.id)
      const uniqueDays = new Set(empRecs.map((r) => r.date)).size
      const totalSec = empRecs.reduce((s, r) => s + attendanceDurationSec(r), 0)
      return {
        employee: e,
        records: empRecs,
        totalDays: uniqueDays,
        totalSec,
        totalLabel: totalSec > 0 ? formatDurationSec(totalSec) : '0 mnt',
      }
    })
  }, [employeesRaw, rangeRecords])

  const selected = useMemo(
    () => (selectedEmpId ? employeeSummaries.find((s) => s.employee.id === selectedEmpId) ?? null : null),
    [selectedEmpId, employeeSummaries],
  )

  const handleExportList = () => {
    downloadXlsx(
      `laporan-absensi_${from}_${to}.xlsx`,
      'Laporan Absensi',
      ['Nama Pegawai', 'Hak Akses', 'Total Kehadiran (Hari)', 'Total Waktu'],
      employeeSummaries.map((s) => [s.employee.name, roleLabel[s.employee.role], s.totalDays, s.totalLabel]),
    )
  }

  // Halaman Detail Absensi Pegawai
  if (selected) {
    const { employee, records: empRecs, totalDays, totalLabel } = selected
    const logs = buildLogRows(empRecs)

    const handleExportDetail = () => {
      downloadXlsx(
        `absensi_${employee.name.toLowerCase().replace(/\s+/g, '-')}_${from}_${to}.xlsx`,
        `Absensi ${employee.name}`,
        ['Absen', 'Waktu', 'Durasi Waktu'],
        logs.map((l) => [l.type, l.timeText, l.durationText]),
      )
    }

    return (
      <div className="mx-auto flex max-w-[1200px] flex-col gap-2.5 md:h-[calc(100dvh-56px-28px)] md:overflow-hidden lg:h-[calc(100dvh-64px-48px)] lg:gap-3.5">
        <AdminPageHeader
          title={`${bi('Absensi', 'Attendance')} · ${employee.name}`}
          subtitle={`${t(`role.${employee.role}`)} · ${bi('Periode', 'Period')} ${formatRangeReadable(from, to)}`}
          actions={
            <>
              <Button variant="secondary" size="sm" onClick={() => setSelectedEmpId(null)}>
                <Icon name="back" size={15} /> {bi('Daftar', 'List')}
              </Button>
              <Button variant="secondary" size="sm" onClick={handleExportDetail} disabled={logs.length === 0}>
                <Icon name="download" size={15} /> Export
              </Button>
            </>
          }
        />

        <LocalOnlyNotice show={server.failed} />

        {/* Kartu Ringkasan Atas Terkunci (Total Waktu dinamis + Pemilih Tanggal) */}
        <Card className="flex flex-none flex-wrap items-center justify-between gap-3 p-4">
          <div className="flex items-center gap-3">
            <span className="flex size-10 items-center justify-center rounded-full bg-core-soft text-xs font-extrabold text-core">
              {employee.name.slice(0, 2).toUpperCase()}
            </span>
            <div>
              <div className="text-sm font-extrabold text-ink">{employee.name}</div>
              <div className="text-xs text-ink-muted">
                {t(`role.${employee.role}`)} · {tenantName}
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <div className="text-right">
              <div className="text-[11px] font-semibold text-ink-muted">
                {bi(`Total Waktu (${totalDays} hari)`, `Total Duration (${totalDays} days)`)}
              </div>
              <div className="text-base font-extrabold text-brand">{totalLabel}</div>
            </div>
            <DateRangePicker compact />
          </div>
        </Card>

        {/* Hanya bagian tabel absen yang di-scroll (tanpa baris Total di bawah) */}
        <Card className="scroll-touch min-h-0 flex-1 overflow-auto p-0">
          <table className="w-full min-w-[520px] border-collapse text-sm">
            <thead className="sticky top-0 z-10 bg-page">
              <tr className="border-b border-line text-left text-xs text-ink-muted">
                <th className="px-4 py-3 font-bold">{bi('Absen', 'Type')}</th>
                <th className="px-4 py-3 font-bold">{bi('Waktu', 'Timestamp')}</th>
                <th className="px-4 py-3 text-right font-bold">{bi('Durasi Waktu', 'Duration')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line-soft">
              {logs.map((l) => (
                <tr key={l.id}>
                  <td className="px-4 py-3">
                    <Badge tone={l.type === 'Masuk' ? 'success' : 'danger'}>
                      {l.type === 'Masuk' ? bi('Masuk', 'Clock In') : bi('Pulang', 'Clock Out')}
                    </Badge>
                  </td>
                  <td className="px-4 py-3 font-semibold text-ink">{l.timeText}</td>
                  <td className={l.highlight ? 'px-4 py-3 text-right font-bold text-ink' : 'px-4 py-3 text-right text-ink-muted'}>
                    {l.durationText}
                  </td>
                </tr>
              ))}
              {logs.length === 0 && (
                <tr>
                  <td colSpan={3} className="px-4 py-10 text-center text-sm text-ink-muted">
                    {bi(
                      'Belum ada catatan absensi pada rentang tanggal ini. Catat absensi melalui menu Profil di layar Kasir.',
                      'No attendance records in this date range. Record clock-in/out from the Profile menu on the Cashier screen.',
                    )}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </Card>
      </div>
    )
  }

  // Halaman Daftar Absensi Pegawai
  return (
    <div className="mx-auto flex max-w-[1200px] flex-col gap-2.5 md:h-[calc(100dvh-56px-28px)] md:overflow-hidden lg:h-[calc(100dvh-64px-48px)] lg:gap-3.5">
      <AdminPageHeader
        title={t('nav.repAttendance')}
        subtitle={`${formatRangeReadable(from, to)} · ${bi('Rekap total kehadiran & durasi kerja pegawai.', 'Summary of staff attendance count & work duration.')}`}
        actions={
          <>
            <DateRangePicker compact />
            <Button variant="secondary" size="sm" onClick={handleExportList} disabled={employeeSummaries.length === 0}>
              <Icon name="download" size={15} /> Export
            </Button>
          </>
        }
      />

      <LocalOnlyNotice show={server.failed} />

      <Card className="scroll-touch min-h-0 flex-1 overflow-auto p-0">
        <table className="w-full min-w-[600px] border-collapse text-sm">
          <thead className="sticky top-0 z-10 bg-page">
            <tr className="border-b border-line text-left text-xs text-ink-muted">
              <th className="px-4 py-3 font-bold">{bi('Nama Pegawai', 'Staff Name')}</th>
              <th className="px-3 py-3 font-bold">{bi('Hak Akses', 'Role')}</th>
              <th className="px-3 py-3 text-right font-bold">{bi('Total Kehadiran', 'Days Present')}</th>
              <th className="px-3 py-3 text-right font-bold">{bi('Total Waktu', 'Total Duration')}</th>
              <th className="px-4 py-3 text-right font-bold">{t('common.actions')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line-soft">
            {employeeSummaries.map((s) => (
              <tr key={s.employee.id}>
                <td className="px-4 py-3 font-bold text-ink">{s.employee.name}</td>
                <td className="px-3 py-3 text-ink-soft">{roleLabel[s.employee.role]}</td>
                <td className="px-3 py-3 text-right font-bold text-ink">{s.totalDays} hari</td>
                <td className="px-3 py-3 text-right font-extrabold text-brand">{s.totalLabel}</td>
                <td className="px-4 py-3 text-right">
                  <Button variant="secondary" size="sm" onClick={() => setSelectedEmpId(s.employee.id)}>
                    Detail
                  </Button>
                </td>
              </tr>
            ))}
            {employeeSummaries.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-10 text-center text-sm text-ink-muted">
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
