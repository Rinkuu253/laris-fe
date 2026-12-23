import { useCallback, useEffect, useMemo, useState } from 'react'
import { Badge, Button, Card, Dialog, Segmented, TextField } from '../../components/ui'
import { DateRangePicker } from '../../components/ui/DateRangePicker'
import { AdminPageHeader } from '../../components/layout/AdminHeaderContext'
import { ErrorBox } from '../auth/LoginPage'
import { container } from '@/di/container'
import {
  FLAG_BILL_TWICE,
  FLAG_SAVED_ORDER_TWICE,
  isPaidTwice,
  voidInputSchema,
  type TransactionDetail,
  type TransactionRow,
} from '@/domain/entities/transaction'
import { paymentMethodLabel, type PaymentMethod } from '@/domain/entities/order'
import { formatRupiah } from '@/core/lib/money'
import { cn } from '@/core/lib/cn'
import { errorMessage } from '@/core/lib/result'
import { formatRangeReadable, useReportDateStore } from '../../stores/report-date-store'
import { useCashierStore } from '../../stores/cashier-store'
import { useSyncStore } from '../../stores/sync-store'
import { useBilingual, useLocale, useTErr } from '../../i18n/useT'

type Filter = 'all' | 'review' | 'voided'

/** Arti penanda server untuk pemilik. */
const flagText = (f: string, bi: (id: string, en: string) => string) =>
  f === FLAG_SAVED_ORDER_TWICE
    ? bi('Kemungkinan dobel: pesanan tersimpan yang sama sudah dibayar', 'Possible duplicate: the same saved order was already paid')
    : f === 'clock_skew'
      ? bi('Jam perangkat tidak cocok', 'Device clock mismatch')
      : f === 'menu_item_missing'
        ? bi('Menu sudah dihapus', 'Menu item deleted')
        : f === 'receipt_number_conflict'
          ? bi('Nomor struk sudah dipakai, diganti otomatis', 'Receipt number was already used, replaced automatically')
          : f === 'points_frozen'
            ? bi('Poin ditukar saat poin member dibekukan', 'Points redeemed while member points were frozen')
            : f === 'points_insufficient'
              ? bi('Poin yang ditukar melebihi saldo member', 'Redeemed more points than the member had')
              : f === FLAG_BILL_TWICE
                ? bi('Item open bill yang sama sudah dibayar di transaksi lain', 'The same open bill items were already paid in another transaction')
                : f

/**
 * Area kelola > Transaksi: daftar transaksi di server, detail, dan void (batal).
 * Hanya pemilik/supervisor (dijaga RequireOwner); alasan wajib; tercatat siapa (PIN yang masuk) dan kapan.
 * Order batal tidak dihitung di omzet, laporan, rekap kas, maupun poin member.
 */
export function TransactionsPage() {
  const bi = useBilingual()
  const te = useTErr()
  const locale = useLocale()
  const { from, to } = useReportDateStore()
  const [rows, setRows] = useState<TransactionRow[] | null>(null)
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [filter, setFilter] = useState<Filter>('all')
  const [error, setError] = useState<string | null>(null)
  const [openId, setOpenId] = useState<string | null>(null)

  // Halaman kembali ke 1 saat periode berganti.
  const [range, setRange] = useState(`${from}|${to}`)
  if (range !== `${from}|${to}`) {
    setRange(`${from}|${to}`)
    setPage(1)
  }
  const load = useCallback(() => {
    container()
      .admin.transactions(from, to, page)
      .then((r) => {
        setError(null)
        setRows(r.items)
        setTotal(r.total)
      })
      .catch((e) => setError(errorMessage(e)))
  }, [from, to, page])
  useEffect(load, [load])

  const visible = useMemo(
    () =>
      (rows ?? []).filter((r) =>
        filter === 'review' ? r.flags.length > 0 && r.status !== 'voided' : filter === 'voided' ? r.status === 'voided' : true,
      ),
    [rows, filter],
  )
  const reviewCount = (rows ?? []).filter((r) => r.flags.length > 0 && r.status !== 'voided').length
  const fmt = (iso: string) => new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(iso))
  const pages = Math.max(1, Math.ceil(total / 100))

  return (
    <div className="mx-auto flex max-w-[1160px] flex-col gap-3 md:h-[calc(100dvh-56px-28px)] md:overflow-hidden lg:h-[calc(100dvh-64px-48px)] lg:gap-4">
      <AdminPageHeader
        title={bi('Transaksi dan void', 'Transactions and voids')}
        subtitle={`${formatRangeReadable(from, to)} · ${bi('Batalkan transaksi yang salah atau dobel. Transaksi batal tidak dihitung di omzet, laporan, dan poin member.', 'Void wrong or duplicate transactions. Voided transactions are excluded from revenue, reports and member points.')}`}
        actions={<DateRangePicker compact />}
      />
      {error && <ErrorBox text={te(error)!} />}
      <div className="flex flex-none flex-wrap items-center gap-2">
        <Segmented
          size="sm"
          label={bi('Tampilkan', 'Show')}
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'all', label: bi('Semua', 'All') },
            { value: 'review', label: `${bi('Perlu ditinjau', 'Needs review')}${reviewCount ? ` (${reviewCount})` : ''}` },
            { value: 'voided', label: bi('Batal', 'Voided') },
          ]}
        />
        <span className="text-xs text-ink-muted">
          {bi(`${total} transaksi`, `${total} transactions`)}
        </span>
      </div>
      <Card className="scroll-touch min-h-0 flex-1 overflow-auto p-0">
        <table className="w-full min-w-[720px] border-collapse text-xs md:text-[13px] lg:text-sm">
          <thead className="sticky top-0 z-10 bg-page">
            <tr className="border-b border-line text-left text-xs text-ink-muted">
              <th className="px-4 py-3 font-bold">{bi('Waktu', 'Time')}</th>
              <th className="px-3.5 py-3 font-bold">{bi('Nomor', 'Number')}</th>
              <th className="px-3.5 py-3 font-bold">{bi('Kasir', 'Cashier')}</th>
              <th className="px-3.5 py-3 text-right font-bold">Total</th>
              <th className="px-3.5 py-3 font-bold">Status</th>
              <th className="px-4 py-3 text-right font-bold">{bi('Aksi', 'Actions')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line-soft">
            {visible.map((r) => {
              const voided = r.status === 'voided'
              return (
                <tr key={r.id} className={cn(voided && 'text-ink-muted')}>
                  <td className="px-4 py-2.5 whitespace-nowrap">{fmt(r.paidAt)}</td>
                  <td className="px-3.5 py-2.5 font-mono">{r.number}</td>
                  <td className="px-3.5 py-2.5">{r.employeeName ?? '-'}</td>
                  <td className={cn('px-3.5 py-2.5 text-right font-bold', voided && 'line-through')}>{formatRupiah(r.total)}</td>
                  <td className="px-3.5 py-2.5">
                    <span className="flex flex-wrap items-center gap-1">
                      {voided ? (
                        <Badge tone="danger">{bi('Batal', 'Voided')}</Badge>
                      ) : r.status === 'refunded' ? (
                        <Badge tone="core">Refund</Badge>
                      ) : (
                        <Badge tone="neutral">{bi('Lunas', 'Paid')}</Badge>
                      )}
                      {!voided && r.flags.some(isPaidTwice) && <Badge tone="danger">{bi('Kemungkinan dobel', 'Possible duplicate')}</Badge>}
                      {!voided && r.flags.some((f) => !isPaidTwice(f)) && <Badge tone="core">{bi('Tinjau', 'Review')}</Badge>}
                    </span>
                  </td>
                  <td className="px-4 py-2 text-right">
                    <Button variant="secondary" size="sm" onClick={() => setOpenId(r.id)}>
                      {bi('Detail', 'Details')}
                    </Button>
                  </td>
                </tr>
              )
            })}
            {rows !== null && visible.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-sm text-ink-muted">
                  {bi('Tidak ada transaksi.', 'No transactions.')}
                </td>
              </tr>
            )}
            {rows === null && !error && (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-sm text-ink-muted">
                  {bi('Memuat...', 'Loading...')}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </Card>
      {pages > 1 && (
        <div className="flex flex-none items-center justify-end gap-2 text-xs">
          <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            {bi('Sebelumnya', 'Previous')}
          </Button>
          <span>
            {page} / {pages}
          </span>
          <Button size="sm" variant="secondary" disabled={page >= pages} onClick={() => setPage(page + 1)}>
            {bi('Berikutnya', 'Next')}
          </Button>
        </div>
      )}
      {openId && <TransactionDialog key={openId} id={openId} onClose={() => setOpenId(null)} onChanged={load} />}
    </div>
  )
}

function TransactionDialog({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: () => void }) {
  const bi = useBilingual()
  const te = useTErr()
  const locale = useLocale()
  const approver = useCashierStore((s) => s.cashier)
  const [detail, setDetail] = useState<TransactionDetail | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [voiding, setVoiding] = useState(false)
  const [reason, setReason] = useState('')
  const [reasonError, setReasonError] = useState<string | undefined>()
  const [busy, setBusy] = useState(false)

  // Dialog dipasang ulang per transaksi (key), jadi state awal selalu bersih.
  useEffect(() => {
    container().admin.transactionDetail(id).then(setDetail).catch((e) => setError(errorMessage(e)))
  }, [id])

  const fmt = (iso: string) => new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso))
  const canVoid = approver && approver.role !== 'kasir'

  const submitVoid = async () => {
    if (!detail || !approver) return
    const r = voidInputSchema.safeParse({ reason })
    if (!r.success) return setReasonError(r.error.issues[0]?.message)
    setBusy(true)
    setError(null)
    try {
      setDetail(await container().admin.voidTransaction(detail.order.id, { reason: r.data.reason, approvedBy: approver.id }))
      setVoiding(false)
      onChanged()
      // Tarik ulang supaya transaksi lokal di perangkat ini juga ditandai batal.
      void useSyncStore.getState().syncNow({ pull: true })
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  const o = detail?.order
  const voidEvent = detail?.events.find((e) => e.type === 'void')

  return (
    <Dialog open onClose={onClose} title={o ? o.number : bi('Detail transaksi', 'Transaction details')} className="max-w-[560px]">
      {error && <ErrorBox text={te(error)!} />}
      {!detail && !error && <p className="m-0 text-sm text-ink-muted">{bi('Memuat...', 'Loading...')}</p>}
      {detail && o && (
        <div className="flex flex-col gap-3 text-sm">
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-soft">
            <span>{fmt(o.paidAt)}</span>
            <span>{o.deviceCode}</span>
            <span>{o.employeeName ?? '-'}</span>
            {o.table && <span>{bi('Meja', 'Table')} {o.table}</span>}
            {o.memberName && <span>Member: {o.memberName}</span>}
          </div>
          {o.flags.length > 0 && o.status !== 'voided' && (
            <div className="rounded-control bg-warning-soft px-3 py-2 text-xs font-semibold text-ink">
              {o.flags.map((f) => flagText(f, bi)).join(' · ')}
            </div>
          )}
          <div className="flex flex-col divide-y divide-line-soft rounded-control border border-line">
            {detail.items.map((it) => (
              <div key={it.id} className="flex justify-between gap-3 px-3 py-2">
                <span className="min-w-0">
                  {it.qty}× {it.name}
                  {it.note ? <span className="block text-xs text-ink-muted">{it.note}</span> : null}
                </span>
                <span className="font-semibold whitespace-nowrap">{formatRupiah(it.lineTotal)}</span>
              </div>
            ))}
          </div>
          <div className="flex flex-col gap-1 text-xs">
            {o.pointsDiscount > 0 && (
              <div className="flex justify-between font-semibold text-success">
                <span>{bi(`Tukar ${o.pointsRedeemed} poin`, `Redeemed ${o.pointsRedeemed} points`)}</span>
                <span>−{formatRupiah(o.pointsDiscount)}</span>
              </div>
            )}
            {detail.payments.map((p) => (
              <div key={p.id} className="flex justify-between">
                <span>{paymentMethodLabel[p.method as PaymentMethod] ?? p.method}{p.reference ? ` · ${p.reference}` : ''}</span>
                <span>{formatRupiah(p.amount)}</span>
              </div>
            ))}
            <div className={cn('flex justify-between text-base font-extrabold', o.status === 'voided' && 'text-ink-muted line-through')}>
              <span>Total</span>
              <span>{formatRupiah(o.total)}</span>
            </div>
          </div>

          {voidEvent ? (
            <div className="rounded-control bg-danger-soft px-3 py-2 text-xs text-danger">
              <b>{bi('Dibatalkan', 'Voided')}</b> {fmt(voidEvent.createdAt)}
              {voidEvent.approvedByName ? ` ${bi('oleh', 'by')} ${voidEvent.approvedByName}` : ''}. {bi('Alasan', 'Reason')}: {voidEvent.reason}
            </div>
          ) : null}
          {voidEvent ? (
            <Button variant="soft" onClick={onClose}>
              {bi('Tutup', 'Close')}
            </Button>
          ) : voiding ? (
            <div className="flex flex-col gap-2">
              <TextField
                label={bi('Alasan batal (wajib)', 'Void reason (required)')}
                placeholder={bi('Mis. dobel bayar pesanan tersimpan', 'E.g. saved order paid twice')}
                value={reason}
                autoFocus
                onChange={(e) => {
                  setReason(e.target.value)
                  setReasonError(undefined)
                }}
                error={te(reasonError)}
              />
              <p className="m-0 text-xs text-ink-muted">
                {bi(
                  `Dicatat atas nama ${approver?.name ?? '-'}. Transaksi tidak dihapus, hanya ditandai batal dan tidak dihitung di omzet, laporan, dan poin member.`,
                  `Recorded under ${approver?.name ?? '-'}. The transaction is not deleted, only marked voided and excluded from revenue, reports and member points.`,
                )}
              </p>
              <div className="flex flex-col gap-2 sm:flex-row-reverse">
                <Button variant="danger" loading={busy} onClick={() => void submitVoid()}>
                  {bi('Batalkan transaksi', 'Void transaction')}
                </Button>
                <Button variant="soft" disabled={busy} onClick={() => setVoiding(false)}>
                  {bi('Kembali', 'Back')}
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-2 sm:flex-row-reverse">
              {canVoid ? (
                <Button variant="danger" onClick={() => setVoiding(true)}>
                  {bi('Batalkan transaksi (void)', 'Void transaction')}
                </Button>
              ) : (
                <span className="text-xs text-ink-muted">{bi('Hanya pemilik atau supervisor yang bisa membatalkan.', 'Only an owner or supervisor can void.')}</span>
              )}
              <Button variant="soft" onClick={onClose}>
                {bi('Tutup', 'Close')}
              </Button>
            </div>
          )}
        </div>
      )}
    </Dialog>
  )
}
