import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { Button, Card, CardTitle, Dialog, Icon, MoneyField, Segmented, TextField } from '../../components/ui'
import { useCashierStore } from '../../stores/cashier-store'
import { useSessionStore } from '../../stores/session-store'
import { useCashRecapStore } from '../../stores/cash-recap-store'
import { usePrinterStore } from '../../stores/printer-store'
import { container } from '@/di/container'
import { closeShift } from '@/domain/usecases/shift'
import { roleLabel } from '@/domain/entities/employee'
import type { ReceiptLine } from '@/domain/services/printer'
import { formatRupiah } from '@/core/lib/money'
import { clock, longDate } from '@/core/lib/date'
import { errorMessage, isAppError } from '@/core/lib/result'
import { cn } from '@/core/lib/cn'

/**
 * Halaman Rekap Kas (full page, dapat diakses Pemilik, Supervisor, dan Kasir):
 * - Ringkasan penjualan shift aktif (Tunai, QRIS, Kartu EDC, Ojol)
 * - Catatan kas masuk / kas keluar operasional selama shift
 * - Perhitungan uang tunai laci + input uang fisik kasir + selisih otomatis
 * - Cetak rekap ke printer thermal & Simpan + Tutup Shift
 */
export function CashRecapPage() {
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
    <div className="mx-auto flex max-w-[1120px] flex-col gap-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <h1 className="m-0 text-2xl font-extrabold tracking-tight md:text-[28px]">Rekap kas</h1>
          <span className="text-sm text-ink-muted">
            {cashier ? `Shift aktif: ${cashier.name} (${roleLabel[cashier.role]})` : 'Shift aktif'}
            {shiftOpenedAt ? ` · Mulai ${clock(new Date(shiftOpenedAt))}` : ''}
          </span>
        </div>
        <Button variant="secondary" size="sm" onClick={() => navigate('/kasir')}>
          <Icon name="back" size={16} /> Kembali ke Kasir
        </Button>
      </header>

      {statusMsg && (
        <div
          role="status"
          className={cn(
            'rounded-control px-4 py-3 text-sm font-semibold',
            statusMsg.ok ? 'bg-success-soft text-success' : 'bg-danger-soft text-danger',
          )}
        >
          {statusMsg.text}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left: Ringkasan Penjualan Shift & Kas Masuk/Keluar */}
        <div className="flex flex-col gap-4 lg:col-span-7">
          <Card className="flex flex-col gap-3 p-4 md:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle>Ringkasan penjualan shift</CardTitle>
              <span className="text-xs font-extrabold text-brand">
                {summary.trxCount} transaksi · {formatRupiah(summary.totalSales)}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <StatTile label={`Tunai (${summary.cashCount})`} value={formatRupiah(summary.cash)} />
              <StatTile label={`QRIS (${summary.qrisCount})`} value={formatRupiah(summary.qris)} />
              <StatTile label={`Kartu EDC (${summary.edcCount})`} value={formatRupiah(summary.edc)} />
              <StatTile label={`Ojol (${summary.ojolCount})`} value={formatRupiah(summary.ojol)} />
            </div>
          </Card>

          <Card className="flex flex-col gap-3 p-4 md:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle>Kas masuk / keluar operasional</CardTitle>
              <Button size="sm" variant="secondary" disabled={!shiftId} onClick={() => setEntryOpen(true)}>
                <Icon name="plus" size={15} /> Catat kas
              </Button>
            </div>
            {shiftEntries.length === 0 ? (
              <p className="m-0 rounded-control bg-page px-4 py-5 text-center text-xs text-ink-muted">
                Belum ada catatan kas masuk atau kas keluar tambahan pada shift ini.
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
          </Card>
        </div>

        {/* Right: Perhitungan Uang Laci & Tutup Shift */}
        <Card className="flex flex-col justify-between gap-4 p-4 md:p-5 lg:col-span-5">
          <div className="flex flex-col gap-3.5">
            <CardTitle>Perhitungan uang laci (Tunai)</CardTitle>
            {/* Modal kas awal laci (dipindah dari layar login PIN ke Rekap Kas) */}
            <div className="rounded-card border border-line bg-page p-3.5">
              <MoneyField
                label="Modal kas awal laci"
                value={openingCash}
                onValueChange={handleOpeningCashChange}
              />
            </div>

            <div className="space-y-2 text-sm">
              <RecapRow label="Penjualan tunai" value={`+${formatRupiah(summary.cash)}`} />
              {cashIn > 0 && <RecapRow label="Kas masuk tambahan" value={`+${formatRupiah(cashIn)}`} tone="success" />}
              {cashOut > 0 && <RecapRow label="Kas keluar operasional" value={`−${formatRupiah(cashOut)}`} tone="danger" />}
              <div className="flex justify-between border-t border-line pt-2 text-base font-extrabold text-ink">
                <span>Seharusnya di laci</span>
                <span>{formatRupiah(expectedCash)}</span>
              </div>
            </div>

            <div className="flex flex-col gap-2.5 rounded-card border border-line bg-page p-3.5">
              <MoneyField
                label="Uang tunai fisik di laci (hasil hitung kasir)"
                value={actualCash}
                onValueChange={(v) => setActualCashInput(v)}
              />
              <div className="flex items-center justify-between pt-0.5 text-xs">
                <span className="font-semibold text-ink-muted">Selisih kas</span>
                <span
                  className={cn(
                    'rounded-badge px-2.5 py-1 font-extrabold',
                    diff === 0
                      ? 'bg-success-soft text-success'
                      : diff > 0
                        ? 'bg-brand-soft text-brand'
                        : 'bg-danger-soft text-danger',
                  )}
                >
                  {diff === 0 ? 'Pas (Rp0)' : diff > 0 ? `Lebih +${formatRupiah(diff)}` : `Kurang −${formatRupiah(Math.abs(diff))}`}
                </span>
              </div>
            </div>
          </div>

          <div className="flex gap-2 border-t border-line-soft pt-3">
            <Button variant="secondary" size="lg" className="flex-1" loading={printing} onClick={() => void printRecap()}>
              <Icon name="printer" size={16} /> Cetak
            </Button>
            <Button
              size="lg"
              className="flex-[1.6]"
              disabled={!activeShift}
              onClick={() => setConfirmClose(true)}
            >
              Simpan &amp; Tutup Shift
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
    <div className="rounded-control border border-line bg-page p-3">
      <div className="text-xs font-semibold text-ink-muted">{label}</div>
      <div className="mt-0.5 text-base font-extrabold text-ink">{value}</div>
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
