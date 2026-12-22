import { useEffect, useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Button, Card, Dialog, Icon, Switch } from '../../components/ui'
import { AdminPageHeader } from '../../components/layout/AdminHeaderContext'
import { container } from '@/di/container'
import {
  MANUAL_TAX_PRODUCT_ID,
  taxNatureLabel,
  toTaxRuleSave,
  type TaxNature,
  type TaxRule,
} from '@/domain/entities/tax'
import { useTaxStore } from '../../stores/tax-store'
import { refreshTaxRules } from '../../stores/tax-sync'
import { errorMessage } from '@/core/lib/result'
import { useBilingual, useT, useTErr } from '../../i18n/useT'
import { ConfirmDialog, SearchBox } from './shared'
import { cn } from '@/core/lib/cn'

interface TaxFormDraft {
  id: string | null
  name: string
  pct: string
  active: boolean
  nature: TaxNature
  productIds: string[]
}

const emptyDraft = (): TaxFormDraft => ({
  id: null,
  name: '',
  pct: '',
  active: true,
  nature: 'exclusive',
  productIds: [],
})

/**
 * Produk > Pajak (sumber tunggal pengaturan pajak & biaya layanan untuk Kasir & Laporan Pajak):
 * - Tabel daftar pajak dengan pencarian, toggle Status aktif, Hapus, Ubah
 * - Halaman Tambah / Ubah Pajak (Simpan dan Buat Lagi, Simpan, Informasi Pajak, Sifat pajak, Produk Kena Pajak)
 * - Pop-up "Pilih produk yang kena pajak" (Cari Produk, Pilih Semua, Tagihan tambahan + seluruh produk Menu)
 */
export function TaxSettingsPage() {
  const t = useT()
  const bi = useBilingual()
  const c = container()
  const menuRaw = useLiveQuery(() => c.catalog.menuItems(), [])
  const menu = useMemo(() => menuRaw ?? [], [menuRaw])

  const rules = useTaxStore((s) => s.rules)
  const [saving, setSaving] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const terr = useTErr()

  useEffect(() => {
    refreshTaxRules().catch((e) => setLoadError(errorMessage(e)))
  }, [])

  /** Simpan ke server lalu segarkan salinan di perangkat. Butuh koneksi. */
  const commit = async (action: () => Promise<unknown>): Promise<boolean> => {
    setSaving(true)
    setLoadError(null)
    try {
      await action()
      await refreshTaxRules()
      return true
    } catch (e) {
      setLoadError(errorMessage(e))
      return false
    } finally {
      setSaving(false)
    }
  }
  const menuIds = () => menu.map((m) => m.id)

  const [search, setSearch] = useState('')
  const [form, setForm] = useState<TaxFormDraft | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [delTarget, setDelTarget] = useState<TaxRule | null>(null)

  // Pop-up "Pilih produk yang kena pajak"
  const [pickerOpen, setPickerOpen] = useState(false)
  const [pickerDraft, setPickerDraft] = useState<string[]>([])
  const [pickerSearch, setPickerSearch] = useState('')

  const allSelectable = useMemo(
    () => [
      { id: MANUAL_TAX_PRODUCT_ID, name: 'Tagihan tambahan' },
      ...menu.map((m) => ({ id: m.id, name: m.name })),
    ],
    [menu],
  )

  const filteredRules = useMemo(() => {
    const kw = search.trim().toLowerCase()
    return rules.filter((r) => !kw || r.name.toLowerCase().includes(kw))
  }, [rules, search])

  const openPicker = () => {
    if (!form) return
    setPickerDraft([...form.productIds])
    setPickerSearch('')
    setPickerOpen(true)
  }

  const saveForm = async (createAnother: boolean) => {
    if (!form || saving) return
    const name = form.name.trim()
    const pct = parseFloat(form.pct.replace(',', '.'))
    if (!name) {
      setFormError('Nama pajak wajib diisi.')
      return
    }
    if (Number.isNaN(pct) || pct <= 0 || pct > 100) {
      setFormError('Persentase pajak harus antara 0,1% hingga 100%.')
      return
    }
    setFormError(null)
    const id = form.id
    const save = toTaxRuleSave({ name, pct, nature: form.nature, active: form.active, productIds: form.productIds }, menuIds())
    const ok = await commit(() => (id ? c.admin.updateTaxRule(id, save) : c.admin.createTaxRule(save)))
    if (ok) setForm(createAnother && !id ? emptyDraft() : null)
  }

  // Halaman Tambah / Ubah Pajak
  if (form) {
    const pickedNames = allSelectable.filter((x) => form.productIds.includes(x.id)).map((x) => x.name)
    const filteredPicker = allSelectable.filter(
      (x) => !pickerSearch.trim() || x.name.toLowerCase().includes(pickerSearch.trim().toLowerCase()),
    )
    const allChecked = filteredPicker.length > 0 && filteredPicker.every((x) => pickerDraft.includes(x.id))

    return (
      <div className="mx-auto flex max-w-[1040px] flex-col gap-4">
        <AdminPageHeader
          title={form.id ? bi('Ubah Pajak', 'Edit Tax') : bi('Tambah Pajak', 'Add Tax')}
          subtitle={bi('Atur informasi pajak, sifat pajak, dan pilih produk yang dikenakan pajak ini.', 'Configure tax details, tax type, and select which products this tax applies to.')}
          actions={
            <>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setForm(null)
                  setFormError(null)
                }}
              >
                <Icon name="back" size={15} /> {bi('Daftar', 'List')}
              </Button>
              {!form.id && (
                <Button variant="secondary" size="md" disabled={saving} onClick={() => saveForm(true)}>
                  {bi('Simpan & Buat Lagi', 'Save & Add Another')}
                </Button>
              )}
              <Button size="md" loading={saving} onClick={() => saveForm(false)}>
                {t('common.save')}
              </Button>
            </>
          }
        />

        {(formError ?? loadError) && (
          <div role="alert" className="rounded-control bg-danger-soft px-4 py-3 text-sm font-semibold text-danger">
            {formError ?? terr(loadError!)}
          </div>
        )}

        <Card className="divide-y divide-line-soft p-0 text-sm">
          {/* 1. Informasi Pajak */}
          <div className="grid grid-cols-1 gap-4 p-5 md:grid-cols-12">
            <div className="font-bold text-ink md:col-span-3 md:pt-2">Informasi Pajak</div>
            <div className="space-y-4 md:col-span-9">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-bold text-ink-muted">
                    <span className="text-danger">*</span>Nama Pajak
                  </label>
                  <input
                    type="text"
                    value={form.name}
                    maxLength={40}
                    placeholder="Mis. Service / PB1 / PPN"
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className="h-11 w-full rounded-control border border-line bg-card px-3.5 text-sm font-semibold text-ink outline-none focus:border-brand"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-bold text-ink-muted">
                    <span className="text-danger">*</span>Persentase Pajak
                  </label>
                  <div className="flex h-11 items-center gap-2 rounded-control border border-line bg-card px-3.5 focus-within:border-brand">
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step={0.5}
                      value={form.pct}
                      placeholder="10"
                      onChange={(e) => setForm({ ...form, pct: e.target.value })}
                      className="h-full w-full border-0 bg-transparent text-sm font-bold text-ink outline-none"
                    />
                    <span className="font-bold text-ink-muted">%</span>
                  </div>
                </div>
              </div>
              <Switch label="Aktifkan" checked={form.active} onChange={(on) => setForm({ ...form, active: on })} />
            </div>
          </div>

          {/* 2. Sifat pajak */}
          <div className="grid grid-cols-1 items-center gap-4 p-5 md:grid-cols-12">
            <div className="font-bold text-ink md:col-span-3">Sifat pajak</div>
            <div className="flex flex-wrap items-center gap-5 md:col-span-9">
              {(['exclusive', 'inclusive'] as TaxNature[]).map((nat) => (
                <label key={nat} className="inline-flex cursor-pointer items-center gap-2.5 text-sm font-semibold text-ink">
                  <input
                    type="radio"
                    name="taxNature"
                    checked={form.nature === nat}
                    onChange={() => setForm({ ...form, nature: nat })}
                    className="size-4 cursor-pointer accent-brand"
                  />
                  <span>{taxNatureLabel[nat]}</span>
                </label>
              ))}
            </div>
          </div>

          {/* 3. Produk Kena Pajak */}
          <div className="grid grid-cols-1 items-start gap-4 p-5 md:grid-cols-12">
            <div className="font-bold text-ink md:col-span-3 md:pt-2">Produk Kena Pajak</div>
            <div className="space-y-3 md:col-span-9">
              <div className="flex flex-wrap items-center gap-3">
                <Button variant="secondary" size="md" onClick={openPicker}>
                  Pilih Produk
                </Button>
                <span className="text-xs font-semibold text-ink-muted">{form.productIds.length} produk dipilih</span>
              </div>
              {pickedNames.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {pickedNames.slice(0, 8).map((n) => (
                    <span
                      key={n}
                      className="rounded-control border border-line bg-page px-2.5 py-1 text-xs font-semibold text-ink"
                    >
                      {n}
                    </span>
                  ))}
                  {pickedNames.length > 8 && (
                    <span className="rounded-control bg-brand-soft px-2.5 py-1 text-xs font-bold text-brand">
                      +{pickedNames.length - 8} lainnya
                    </span>
                  )}
                </div>
              ) : (
                <p className="m-0 text-xs text-ink-muted">
                  Belum ada produk dipilih. Klik <strong>Pilih Produk</strong> untuk memilih menu atau Tagihan tambahan.
                </p>
              )}
            </div>
          </div>
        </Card>

        {/* Pop-up Pilih Produk yang Kena Pajak */}
        <Dialog
          open={pickerOpen}
          onClose={() => setPickerOpen(false)}
          title="Pilih produk yang kena pajak"
          className="max-w-[520px]"
        >
          <div className="flex h-[420px] max-h-[65dvh] flex-col gap-3">
            <label className="flex h-10 flex-none items-center gap-2 rounded-control border border-line bg-card px-3">
              <Icon name="search" size={16} className="text-ink-muted" />
              <input
                type="search"
                value={pickerSearch}
                onChange={(e) => setPickerSearch(e.target.value)}
                placeholder="Cari Produk"
                className="h-full min-w-0 flex-1 border-0 bg-transparent text-sm text-ink outline-none"
              />
            </label>

            <div className="scroll-touch min-h-0 flex-1 overflow-y-auto rounded-control border border-line bg-card">
              <table className="w-full border-collapse text-sm">
                <thead className="sticky top-0 z-10 bg-page">
                  <tr className="border-b border-line text-left text-xs text-ink">
                    <th className="w-14 px-4 py-3">
                      <input
                        type="checkbox"
                        aria-label="Pilih semua produk"
                        checked={allChecked}
                        onChange={(e) => {
                          if (e.target.checked) {
                            const merged = new Set([...pickerDraft, ...filteredPicker.map((x) => x.id)])
                            setPickerDraft([...merged])
                          } else {
                            const removeSet = new Set(filteredPicker.map((x) => x.id))
                            setPickerDraft(pickerDraft.filter((id) => !removeSet.has(id)))
                          }
                        }}
                        className="size-4 cursor-pointer accent-brand"
                      />
                    </th>
                    <th className="px-2 py-3 font-extrabold">Produk</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line-soft">
                  {filteredPicker.map((it) => {
                    const checked = pickerDraft.includes(it.id)
                    return (
                      <tr
                        key={it.id}
                        onClick={() =>
                          setPickerDraft((prev) =>
                            prev.includes(it.id) ? prev.filter((x) => x !== it.id) : [...prev, it.id],
                          )
                        }
                        className="cursor-pointer hover:bg-page"
                      >
                        <td className="px-4 py-3">
                          <input
                            type="checkbox"
                            checked={checked}
                            readOnly
                            className="pointer-events-none size-4 accent-brand"
                          />
                        </td>
                        <td className="px-2 py-3 font-semibold text-ink">{it.name}</td>
                      </tr>
                    )
                  })}
                  {filteredPicker.length === 0 && (
                    <tr>
                      <td colSpan={2} className="px-4 py-8 text-center text-xs text-ink-muted">
                        Produk tidak ditemukan.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="flex flex-none items-center justify-between gap-2 pt-1">
              <span className="text-xs font-semibold text-ink-muted">{pickerDraft.length} produk dipilih</span>
              <div className="flex items-center gap-2">
                <Button variant="secondary" size="md" onClick={() => setPickerOpen(false)}>
                  Tutup
                </Button>
                <Button
                  size="md"
                  onClick={() => {
                    setForm({ ...form, productIds: [...pickerDraft] })
                    setPickerOpen(false)
                  }}
                >
                  Simpan
                </Button>
              </div>
            </div>
          </div>
        </Dialog>
      </div>
    )
  }

  // Halaman Daftar Pajak
  return (
    <div className="mx-auto flex max-w-[1160px] flex-col gap-2.5 md:h-[calc(100dvh-56px-28px)] md:overflow-hidden lg:h-[calc(100dvh-64px-48px)] lg:gap-4">
      <AdminPageHeader
        title={t('nav.tax')}
        subtitle={bi(
          'Atur daftar pajak dan biaya layanan yang dikenakan pada produk. Dihitung paralel setelah diskon; pesanan Ojek online bebas pajak.',
          'Manage taxes and service charges applied to products. Calculated in parallel after discount; online delivery orders are tax-free.',
        )}
        actions={
          <Button size="md" onClick={() => setForm(emptyDraft())}>
            <Icon name="plus" size={16} /> {bi('Tambah Pajak', 'Add Tax')}
          </Button>
        }
      />

      {loadError && (
        <div role="alert" className="flex-none rounded-control bg-danger-soft px-4 py-3 text-sm font-semibold text-danger">
          {terr(loadError)}
        </div>
      )}

      <div className="flex-none">
        <SearchBox value={search} onChange={setSearch} label={bi('Cari Nama Pajak', 'Search tax name')} />
      </div>

      <Card className="scroll-touch min-h-0 flex-1 overflow-auto p-0">
        <table className="w-full min-w-[640px] border-collapse text-xs lg:text-sm">
          <thead className="sticky top-0 z-10 bg-page">
            <tr className="border-b border-line text-left text-[11px] text-ink-muted lg:text-xs">
              <th className="px-3.5 py-2.5 font-bold lg:px-4 lg:py-3">{bi('Nama Pajak', 'Tax Name')}</th>
              <th className="px-3 py-2.5 font-bold lg:py-3">{bi('Sifat Pajak', 'Tax Type')}</th>
              <th className="px-3 py-2.5 font-bold lg:py-3">{bi('Persentase Pajak', 'Tax Rate')}</th>
              <th className="px-3 py-2.5 text-right font-bold lg:py-3">{bi('Produk Kena Pajak', 'Taxable Products')}</th>
              <th className="px-3 py-2.5 font-bold lg:py-3">{t('common.status')}</th>
              <th className="px-3.5 py-2.5 text-right font-bold lg:px-4 lg:py-3">{t('common.actions')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line-soft">
            {filteredRules.map((rule) => (
              <tr key={rule.id}>
                <td className="px-4 py-3.5 font-bold text-ink">{rule.name}</td>
                <td className="px-3 py-3.5 text-ink-soft">{taxNatureLabel[rule.nature]}</td>
                <td className="px-3 py-3.5 font-semibold text-ink">{rule.pct}%</td>
                <td className="px-3 py-3.5 text-right font-semibold text-ink">{rule.productIds.length}</td>
                <td className="px-3 py-3.5">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={rule.active}
                    aria-label={`Aktifkan ${rule.name}`}
                    disabled={saving}
                    onClick={() => void commit(() => c.admin.updateTaxRule(rule.id, { active: !rule.active }))}
                    className={cn(
                      'relative inline-flex h-6 w-11 cursor-pointer items-center rounded-full border-0 transition',
                      rule.active ? 'bg-brand' : 'bg-line-strong/50',
                    )}
                  >
                    <span
                      className={cn(
                        'inline-block size-4 rounded-full bg-white shadow transition-transform',
                        rule.active ? 'translate-x-6' : 'translate-x-1',
                      )}
                    />
                  </button>
                </td>
                <td className="px-4 py-3.5 text-right whitespace-nowrap">
                  <Button variant="danger" size="sm" onClick={() => setDelTarget(rule)}>
                    Hapus
                  </Button>{' '}
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() =>
                      setForm({
                        id: rule.id,
                        name: rule.name,
                        pct: String(rule.pct),
                        active: rule.active,
                        nature: rule.nature,
                        productIds: [...rule.productIds],
                      })
                    }
                  >
                    Ubah
                  </Button>
                </td>
              </tr>
            ))}
            {filteredRules.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-sm text-ink-muted">
                  Belum ada pengaturan pajak. Klik <strong>Tambah Pajak</strong> untuk membuat baru.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </Card>

      <ConfirmDialog
        open={!!delTarget}
        title={`Hapus pajak "${delTarget?.name ?? ''}"?`}
        description="Pajak ini tidak lagi dikenakan di kasir. Riwayat transaksi lama tetap tersimpan."
        confirmLabel="Hapus"
        onClose={() => setDelTarget(null)}
        onConfirm={() => {
          if (delTarget) void commit(() => c.admin.deleteTaxRule(delTarget.id))
        }}
      />
    </div>
  )
}
