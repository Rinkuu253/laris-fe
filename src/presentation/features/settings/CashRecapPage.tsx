import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { Button, Card, CardTitle, Dialog, Icon, MoneyField, Segmented, TextField } from '../../components/ui'
import { AdminPageHeader } from '../../components/layout/AdminHeaderContext'
import { useCashierStore } from '../../stores/cashier-store'
import { useSessionStore } from '../../stores/session-store'
import { useCashRecapStore } from '../../stores/cash-recap-store'
import { usePrinterStore } from '../../stores/printer-store'
import { container } from '@/di/container'
import { closeShift } from '@/domain/usecases/shift'
import type { ReceiptLine } from '@/domain/services/printer'
import { formatRupiah } from '@/core/lib/money'
import { clock, longDate } from '@/core/lib/date'
import { errorMessage, isAppError } from '@/core/lib/result'
import { cn } from '@/core/lib/cn'
import { useBilingual, useT } from '../../i18n/useT'

/**
 * Halaman Rekap Kas (full page, dapat diakses Pemilik, Supervisor, dan Kasir):
 * - Ringkasan penjualan shift aktif (Tunai, QRIS, Kartu EDC, Ojol)
 * - Catatan kas masuk / kas keluar operasional selama shift
 * - Perhitungan uang tunai laci + input uang fisik kasir + selisih otomatis
 * - Cetak rekap ke printer thermal & Simpan + Tutup Shift
 */
export function CashRecapPage() {
  const t = useT()
  const bi = useBilingual()
  const navigate = useNavigate()
  const c = container()
  const device = useSessionStore((s) => s.device)
  const tenant = useSessionStore((s) => s.auth?.tenant.name ?? 'Laris')
  const { cashier, shiftId, shiftOpenedAt, signOut } = useCashierStore()
  const printer = usePrinterStore()
  const { entries, addEntry, removeEntry } = useCashRecapStore()

  const activeShift = useLiveQuery(() => (device ? c.shifts.current(device.id) : Promise.resolve(null)), [device?.id])
  const shiftOrdersRaw = useLiveQuery(() => (shiftId ? c.orders.byShift(shiftId) : Promise.resolve([])), [shiftId])
  const shiftOrders = useMemo(() => shiftOrdersRaw ?? [], [shiftOrdersRaw])

  const shiftEntries = useMemo(
    () => (shiftId ? entries.filter((e) => e.shiftId === shiftId) : []),
    [entries, shiftId],
  )

  const summary = useMemo(() => {
    let cash = 0
    let cashCount = 0
    let qris = 0
    let qrisCount = 0
    let edc = 0
    let edcCount = 0
    let ojol = 0
    let ojolCount = 0
    for (const o of shiftOrders) {
      for (const p of o.payments) {
        if (p.method === 'cash') {
          cash += p.amount
          cashCount += 1
        } else if (p.method === 'qris') {
          qris += p.amount
          qrisCount += 1
        } else if (p.method === 'edc') {
          edc += p.amount
          edcCount += 1
        } else if (p.method === 'ojol') {
          ojol += p.amount
          ojolCount += 1
        }
      }
    }
    return {
      cash,
      cashCount,
      qris,
      qrisCount,
      edc,
      edcCount,
      ojol,
      ojolCount,
      totalSales: cash + qris + edc + ojol,
      trxCount: shiftOrders.length,
    }
  }, [shiftOrders])

  const [openingCashDraft, setOpeningCashDraft] = useState<number | null>(null)
  const openingCash = openingCashDraft ?? activeShift?.openingCash ?? 0
  const cashIn = shiftEntries.filter((e) => e.type === 'in').reduce((s, e) => s + e.amount, 0)
  const cashOut = shiftEntries.filter((e) => e.type === 'out').reduce((s, e) => s + e.amount, 0)
  const expectedCash = Math.max(0, openingCash + summary.cash + cashIn - cashOut)

  const [actualCashInput, setActualCashInput] = useState<number | null>(null)
  const actualCash = actualCashInput ?? expectedCash

  const handleOpeningCashChange = (v: number) => {
    const clean = Math.max(0, v)
    setOpeningCashDraft(clean)
    if (activeShift) {
      void c.shifts.updateOpeningCash(activeShift.id, clean)
    }
  }

  const diff = actualCash - expectedCash

  // Add cash entry dialog
  const [entryOpen, setEntryOpen] = useState(false)
  const [entryType, setEntryType] = useState<'in' | 'out'>('out')
  const [entryNote, setEntryNote] = useState('')
  const [entryAmount, setEntryAmount] = useState(0)

  // Close shift confirmation & status
  const [confirmClose, setConfirmClose] = useState(false)
  const [closing, setClosing] = useState(false)
  const [printing, setPrinting] = useState(false)
  const [statusMsg, setStatusMsg] = useState<{ ok: boolean; text: string } | null>(null)

  const submitEntry = (e: React.FormEvent) => {
    e.preventDefault()
    if (!shiftId || !entryNote.trim() || entryAmount <= 0) return
    addEntry({ shiftId, type: entryType, note: entryNote.trim(), amount: entryAmount })
    setEntryNote('')
    setEntryAmount(0)
    setEntryOpen(false)
  }

  const buildRecapReceipt = (): ReceiptLine[] => {
    const now = new Date()
    const sep = '--------------------------------'
    const row = (l: string, r: string): ReceiptLine => {
      const gap = Math.max(1, 32 - l.length - r.length)
      return { kind: 'text', text: l + ' '.repeat(gap) + r }
    }
    return [
      { kind: 'text', text: tenant, align: 'center', bold: true },
      { kind: 'text', text: 'REKAP KAS SHIFT', align: 'center', bold: true },
      { kind: 'text', text: `${longDate(now)} ${clock(now)}`, align: 'center' },
      { kind: 'text', text: sep },
      { kind: 'text', text: `Petugas: ${cashier?.name ?? '-'}` },
      { kind: 'text', text: `Mulai  : ${shiftOpenedAt ? clock(new Date(shiftOpenedAt)) : '-'}` },
      { kind: 'text', text: sep },
      row('Tunai', formatRupiah(summary.cash)),
      row('QRIS', formatRupiah(summary.qris)),
      row('Kartu EDC', formatRupiah(summary.edc)),
      ...(summary.ojol > 0 ? [row('Ojek Online', formatRupiah(summary.ojol))] : []),
      row('Total Penjualan', formatRupiah(summary.totalSales)),
      { kind: 'text', text: sep },
      row('Modal Awal', formatRupiah(openingCash)),
      row('+ Tunai', formatRupiah(summary.cash)),
      ...(cashIn > 0 ? [row('+ Kas Masuk', formatRupiah(cashIn))] : []),
      ...(cashOut > 0 ? [row('- Kas Keluar', formatRupiah(cashOut))] : []),
      row('Seharusnya', formatRupiah(expectedCash)),
      row('Fisik di Laci', formatRupiah(actualCash)),
      row('Selisih', diff === 0 ? 'Rp0 (Pas)' : `${diff > 0 ? '+' : '-'}${formatRupiah(Math.abs(diff))}`),
      { kind: 'text', text: sep },
    ]
  }

  const printRecap = async () => {
    setPrinting(true)
    setStatusMsg(null)
    try {
      await printer.print(buildRecapReceipt())
      setStatusMsg({ ok: true, text: 'Rekap kas berhasil dikirim ke printer.' })
    } catch (e) {
      if (!(isAppError(e) && e.code === 'PICKER_CANCELLED')) {
        setStatusMsg({ ok: false, text: errorMessage(e) })
      }
    } finally {
      setPrinting(false)
    }
  }

  const handleCloseShift = async () => {
    if (!activeShift) return
    setClosing(true)
    setStatusMsg(null)
    try {
      const updatedShift = { ...activeShift, openingCash }
      await closeShift(c.shifts, updatedShift, { closingCash: actualCash, expectedCash })
      setConfirmClose(false)
      signOut()
      navigate('/pin', { replace: true })
    } catch (e) {
      setStatusMsg({ ok: false, text: errorMessage(e) })
    } finally {
      setClosing(false)
    }
  }

  return (
    <div className="mx-auto flex max-w-[1160px] flex-col gap-3 md:h-[calc(100dvh-56px-28px)] md:overflow-hidden lg:h-[calc(100dvh-64px-48px)]">
      <AdminPageHeader
        title={t('nav.rekap')}
        subtitle={`${cashier ? `${bi('Shift aktif', 'Active shift')}: ${cashier.name} (${t(`role.${cashier.role}`)})` : bi('Shift aktif', 'Active shift')}${shiftOpenedAt ? ` · ${bi('Mulai', 'Started')} ${clock(new Date(shiftOpenedAt))}` : ''}`}
        actions={
          <Button variant="secondary" size="sm" className="hidden lg:inline-flex" onClick={() => navigate('/kasir')}>
            <Icon name="back" size={16} /> {bi('Kembali ke Kasir', 'Back to Cashier')}
          </Button>
        }
      />

      {statusMsg && (
        <div
          role="status"
          className={cn(
            'flex-none rounded-control px-3.5 py-2.5 text-xs font-semibold lg:px-4 lg:py-3 lg:text-sm',
            statusMsg.ok ? 'bg-success-soft text-success' : 'bg-danger-soft text-danger',
          )}
        >
          {statusMsg.text}
        </div>
      )}

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 md:grid-cols-12 lg:gap-4">
        {/* Left: Ringkasan Penjualan Shift & Kas Masuk/Keluar */}
        <div className="flex min-h-0 flex-col gap-3 md:col-span-7">
          <Card className="flex flex-none flex-col gap-2.5 p-3.5 lg:p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle className="text-sm lg:text-base">{bi('Ringkasan penjualan shift', 'Shift sales summary')}</CardTitle>
              <span className="text-xs font-extrabold text-brand">
                {summary.trxCount} {bi('transaksi', 'orders')} · {formatRupiah(summary.totalSales)}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <StatTile label={`${t('pay.cash')} (${summary.cashCount})`} value={formatRupiah(summary.cash)} />
              <StatTile label={`${t('pay.qris')} (${summary.qrisCount})`} value={formatRupiah(summary.qris)} />
              <StatTile label={`${t('pay.edc')} (${summary.edcCount})`} value={formatRupiah(summary.edc)} />
              <StatTile label={`${bi('Ojol', 'Online')} (${summary.ojolCount})`} value={formatRupiah(summary.ojol)} />
            </div>
          </Card>

          <Card className="flex min-h-0 flex-1 flex-col gap-2.5 p-3.5 lg:p-4">
            <div className="flex flex-none flex-wrap items-center justify-between gap-2">
              <CardTitle className="text-sm lg:text-base">{bi('Kas masuk / keluar operasional', 'Operational cash in / out')}</CardTitle>
              <Button size="sm" variant="secondary" disabled={!shiftId} onClick={() => setEntryOpen(true)}>
                <Icon name="plus" size={15} /> {bi('Catat kas', 'Record cash')}
              </Button>
            </div>
            <div className="scroll-touch min-h-0 flex-1 overflow-y-auto pr-0.5">
              {shiftEntries.length === 0 ? (
                <p className="m-0 rounded-control bg-page px-4 py-5 text-center text-xs text-ink-muted">
                  {bi('Belum ada catatan kas masuk atau kas keluar tambahan pada shift ini.', 'No additional cash in or cash out recorded in this shift.')}
                </p>
              ) : (
                <div className="flex flex-col gap-2">
                  {shiftEntries.map((e) => (
                    <div
                      key={e.id}
                      className="flex items-center justify-between gap-3 rounded-control border border-line-soft bg-page px-3.5 py-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="truncate font-bold text-ink">{e.note}</div>
                        <div className="text-[11px] text-ink-muted">
                          {e.type === 'in' ? 'Kas masuk' : 'Kas keluar'} · {clock(new Date(e.createdAt))}
                        </div>
                      </div>
                      <div className="flex flex-none items-center gap-2">
                        <span className={cn('text-sm font-extrabold', e.type === 'in' ? 'text-success' : 'text-danger')}>
                          {e.type === 'in' ? '+' : '−'}
                          {formatRupiah(e.amount)}
                        </span>
                        <button
                          type="button"
                          aria-label={`Hapus ${e.note}`}
                          onClick={() => removeEntry(e.id)}
                          className="flex size-8 cursor-pointer items-center justify-center rounded-control border-0 bg-transparent text-ink-muted hover:bg-danger-soft hover:text-danger"
                        >
                          <Icon name="x" size={14} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </Card>
        </div>

        {/* Right: Perhitungan Uang Laci & Tutup Shift */}
        <Card className="flex min-h-0 flex-col justify-between gap-3 p-3.5 md:col-span-5 lg:p-4">
          <div className="scroll-touch flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto pr-0.5">
            <CardTitle className="text-sm lg:text-base">{bi('Perhitungan uang laci (Tunai)', 'Cash drawer calculation')}</CardTitle>
            {/* Modal kas awal laci (dipindah dari layar login PIN ke Rekap Kas) */}
            <div className="rounded-card border border-line bg-page p-2.5 lg:p-3">
              <MoneyField
                label={bi('Modal kas awal laci', 'Opening cash in drawer')}
                value={openingCash}
                onValueChange={handleOpeningCashChange}
              />
            </div>

            <div className="space-y-1.5 text-xs lg:text-sm">
              <RecapRow label={bi('Penjualan tunai', 'Cash sales')} value={`+${formatRupiah(summary.cash)}`} />
              {cashIn > 0 && <RecapRow label={bi('Kas masuk tambahan', 'Additional cash in')} value={`+${formatRupiah(cashIn)}`} tone="success" />}
              {cashOut > 0 && <RecapRow label={bi('Kas keluar operasional', 'Operational cash out')} value={`−${formatRupiah(cashOut)}`} tone="danger" />}
              <div className="flex justify-between border-t border-line pt-1.5 text-sm font-extrabold text-ink lg:text-base">
                <span>{bi('Seharusnya di laci', 'Expected in drawer')}</span>
                <span>{formatRupiah(expectedCash)}</span>
              </div>
            </div>

            <div className="flex flex-col gap-2 rounded-card border border-line bg-page p-2.5 lg:p-3">
              <MoneyField
                label={bi('Uang tunai fisik di laci (hasil hitung kasir)', 'Actual cash counted in drawer')}
                value={actualCash}
                onValueChange={(v) => setActualCashInput(v)}
              />
              <div className="flex items-center justify-between pt-0.5 text-xs">
                <span className="font-semibold text-ink-muted">{bi('Selisih kas', 'Cash variance')}</span>
                <span
                  className={cn(
                    'rounded-badge px-2.5 py-0.5 font-extrabold',
                    diff === 0
                      ? 'bg-success-soft text-success'
                      : diff > 0
                        ? 'bg-brand-soft text-brand'
                        : 'bg-danger-soft text-danger',
                  )}
                >
                  {diff === 0
                    ? bi('Pas (Rp0)', 'Exact (Rp0)')
                    : diff > 0
                      ? `${bi('Lebih', 'Over')} +${formatRupiah(diff)}`
                      : `${bi('Kurang', 'Short')} −${formatRupiah(Math.abs(diff))}`}
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-none gap-2 border-t border-line-soft pt-2.5">
            <Button variant="secondary" size="md" className="flex-1" loading={printing} onClick={() => void printRecap()}>
              <Icon name="printer" size={15} /> {bi('Cetak', 'Print')}
            </Button>
            <Button
              size="md"
              className="flex-[1.6]"
              disabled={!activeShift}
              onClick={() => setConfirmClose(true)}
            >
              {bi('Simpan & Tutup Shift', 'Save & Close Shift')}
            </Button>
          </div>
        </Card>
      </div>

      {/* Dialog Tambah Kas Masuk / Keluar */}
      <Dialog
        open={entryOpen}
        onClose={() => setEntryOpen(false)}
        title="Catat kas masuk / keluar"
        description="Catat pengeluaran kecil (mis. beli es batu, galon) atau tambahan modal uang kembalian."
        className="max-w-[440px]"
      >
        <form onSubmit={submitEntry} className="flex flex-col gap-3.5">
          <Segmented<'in' | 'out'>
            block
            size="sm"
            label="Jenis kas"
            value={entryType}
            options={[
              { value: 'out', label: 'Kas keluar' },
              { value: 'in', label: 'Kas masuk' },
            ]}
            onChange={setEntryType}
          />
          <TextField
            label="Keterangan"
            placeholder="Mis. Beli es batu & air galon"
            value={entryNote}
            maxLength={60}
            onChange={(e) => setEntryNote(e.target.value)}
          />
          <MoneyField label="Nominal" value={entryAmount} onValueChange={setEntryAmount} />
          <div className="flex gap-2 pt-1">
            <Button variant="secondary" size="lg" className="flex-1" onClick={() => setEntryOpen(false)}>
              Batal
            </Button>
            <Button type="submit" size="lg" className="flex-[2]" disabled={!entryNote.trim() || entryAmount <= 0}>
              Simpan catatan
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Dialog Konfirmasi Tutup Shift */}
      <Dialog
        open={confirmClose}
        onClose={() => setConfirmClose(false)}
        title="Tutup shift sekarang?"
        description={`Uang fisik ${formatRupiah(actualCash)} (${diff === 0 ? 'pas' : diff > 0 ? `lebih ${formatRupiah(diff)}` : `kurang ${formatRupiah(Math.abs(diff))}`}). Setelah tutup shift, layar akan kembali ke PIN untuk membuka shift baru.`}
        className="max-w-[420px]"
      >
        <div className="flex gap-2">
          <Button variant="secondary" size="lg" className="flex-1" onClick={() => setConfirmClose(false)}>
            Batal
          </Button>
          <Button size="lg" className="flex-1" loading={closing} onClick={() => void handleCloseShift()}>
            Ya, tutup shift
          </Button>
        </div>
      </Dialog>
    </div>
  )
}

function StatTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-control border border-line bg-page p-2.5 lg:p-3">
      <div className="truncate text-[11px] font-semibold text-ink-muted lg:text-xs">{label}</div>
      <div className="mt-0.5 truncate text-sm font-extrabold text-ink lg:text-base">{value}</div>
    </div>
  )
}

function RecapRow({ label, value, tone }: { label: string; value: string; tone?: 'success' | 'danger' }) {
  return (
    <div className="flex justify-between">
      <span className="text-ink-soft">{label}</span>
      <span className={cn('font-bold', tone === 'success' ? 'text-success' : tone === 'danger' ? 'text-danger' : 'text-ink')}>
        {value}
      </span>
    </div>
  )
}
