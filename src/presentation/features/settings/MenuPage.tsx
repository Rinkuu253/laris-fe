import { useCallback, useEffect, useMemo, useState } from 'react'
import { Badge, Button, Card, CardTitle, Dialog, Icon, MoneyField, SelectField, Switch, TextField } from '../../components/ui'
import { ErrorBox } from '../auth/LoginPage'
import { useSyncStore } from '../../stores/sync-store'
import { container } from '@/di/container'
import { categoryInputSchema, menuItemInputSchema, type Category, type MenuItem, type MenuItemInput } from '@/domain/entities/menu'
import { formatRupiah } from '@/core/lib/money'
import { errorMessage } from '@/core/lib/result'
import { cn } from '@/core/lib/cn'

type ItemTarget = { mode: 'new' } | { mode: 'edit'; item: MenuItem }
type CatTarget = { mode: 'new' } | { mode: 'edit'; cat: Category }
type DelTarget = { kind: 'item'; item: MenuItem } | { kind: 'cat'; cat: Category }

/** Master data menu: kategori, item, harga, harga ojol, add-on, dan status habis. Sampai ke kasir saat sinkron. */
export function MenuPage() {
  const [cats, setCats] = useState<Category[]>([])
  const [items, setItems] = useState<MenuItem[]>([])
  const [error, setError] = useState<string | null>(null)
  const [filter, setFilter] = useState('all')
  const [q, setQ] = useState('')
  const [itemDialog, setItemDialog] = useState<ItemTarget | null>(null)
  const [catDialog, setCatDialog] = useState<CatTarget | null>(null)
  const [del, setDel] = useState<DelTarget | null>(null)

  const load = useCallback(() => {
    const a = container().admin
    Promise.all([a.categories(), a.menuItems()])
      .then(([c, m]) => {
        setCats(c)
        setItems(m)
      })
      .catch((e) => setError(errorMessage(e)))
  }, [])
  useEffect(load, [load])

  /** Muat ulang daftar, lalu tarik ke salinan lokal supaya kasir langsung melihat perubahan. */
  const after = () => {
    setError(null)
    load()
    void useSyncStore.getState().syncNow({ pull: true })
  }
  const run = async (fn: () => Promise<unknown>) => {
    try {
      await fn()
      after()
    } catch (e) {
      setError(errorMessage(e))
    }
  }

  const catName = (id: string) => cats.find((c) => c.id === id)?.name ?? '—'
  const visible = useMemo(
    () =>
      items
        .filter((m) => (filter === 'all' || m.categoryId === filter) && m.name.toLowerCase().includes(q.trim().toLowerCase()))
        .sort((a, b) => a.name.localeCompare(b.name, 'id')),
    [items, filter, q],
  )
  const countIn = (id: string) => items.filter((m) => m.categoryId === id).length

  return (
    <div className="mx-auto flex max-w-[1100px] flex-col gap-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="m-0 text-[28px] font-extrabold tracking-tight">Menu</h1>
          <span className="text-[15px] text-ink-muted">Kategori, harga, harga ojol, add-on, dan stok habis. Perubahan sampai ke kasir saat sinkron berikutnya.</span>
        </div>
        <Button size="lg" onClick={() => setItemDialog({ mode: 'new' })} disabled={!cats.length}>
          <Icon name="plus" /> Tambah menu
        </Button>
      </header>
      {error && <ErrorBox text={error} />}

      <Card className="flex flex-col gap-3 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <CardTitle>Kategori</CardTitle>
          <Button variant="secondary" size="sm" onClick={() => setCatDialog({ mode: 'new' })}>
            <Icon name="plus" size={16} /> Tambah kategori
          </Button>
        </div>
        {cats.length === 0 ? (
          <p className="m-0 text-sm text-ink-muted">Belum ada kategori. Buat kategori dulu, mis. Kopi atau Makanan, lalu tambah menu.</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {cats.map((c, i) => (
              <div key={c.id} className="flex items-center gap-1 rounded-control border border-line bg-page py-1 pr-1 pl-3.5">
                <span className="text-[15px] font-bold">{c.name}</span>
                <span className="mr-1 text-[13px] text-ink-muted">{countIn(c.id)}</span>
                <IconButton label={`Geser ${c.name} ke kiri`} icon="back" disabled={i === 0} onClick={() => run(() => swapSort(cats, i, i - 1))} />
                <IconButton label={`Ubah ${c.name}`} icon="edit" onClick={() => setCatDialog({ mode: 'edit', cat: c })} />
                <IconButton label={`Hapus ${c.name}`} icon="trash" danger onClick={() => setDel({ kind: 'cat', cat: c })} />
              </div>
            ))}
          </div>
        )}
      </Card>

      <div className="flex flex-wrap items-center gap-2">
        <label className="flex h-11 min-w-[200px] flex-1 items-center gap-2 rounded-control border border-line-strong bg-card px-3.5">
          <Icon name="search" className="text-ink-muted" />
          <span className="sr-only">Cari menu</span>
          <input value={q} onChange={(e) => setQ(e.target.value)} type="search" placeholder="Cari menu" className="h-full min-w-0 flex-1 border-0 bg-transparent outline-none" />
        </label>
        <SelectField label={<span className="sr-only">Kategori</span>} value={filter} onChange={(e) => setFilter(e.target.value)} className="h-11 min-w-[180px]">
          <option value="all">Semua kategori</option>
          {cats.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </SelectField>
      </div>

      <Card className="overflow-x-auto p-0">
        <table className="w-full min-w-[760px] border-collapse text-[15px]">
          <thead>
            <tr className="text-left text-[13px] text-ink-muted">
              <th className="px-[18px] py-3.5 font-bold">Menu</th>
              <th className="px-[18px] py-3.5 font-bold">Kategori</th>
              <th className="px-[18px] py-3.5 text-right font-bold">Harga</th>
              <th className="px-[18px] py-3.5 text-right font-bold">Harga ojol</th>
              <th className="px-[18px] py-3.5 font-bold">Status</th>
              <th className="px-[18px] py-3.5">
                <span className="sr-only">Aksi</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {visible.map((m) => (
              <tr key={m.id} className="border-t border-line-soft">
                <td className="px-[18px] py-3">
                  <span className="block font-bold">{m.name}</span>
                  {m.addons.length > 0 && <span className="text-[13px] text-ink-muted">Add-on: {m.addons.map((a) => a.name).join(', ')}</span>}
                </td>
                <td className="px-[18px] py-3 text-ink-soft">{catName(m.categoryId)}</td>
                <td className="px-[18px] py-3 text-right font-semibold whitespace-nowrap">{formatRupiah(m.price)}</td>
                <td className="px-[18px] py-3 text-right whitespace-nowrap text-ink-soft">{m.onlinePrice === null ? 'Sama' : formatRupiah(m.onlinePrice)}</td>
                <td className="px-[18px] py-3">
                  <button
                    type="button"
                    aria-pressed={m.available}
                    onClick={() => run(() => container().admin.updateMenuItem(m.id, { available: !m.available }))}
                    className="flex min-h-11 cursor-pointer items-center border-0 bg-transparent p-0"
                    title="Ketuk untuk mengubah"
                  >
                    <Badge tone={m.available ? 'success' : 'warning'}>{m.available ? 'Tersedia' : 'Habis'}</Badge>
                  </button>
                </td>
                <td className="px-[18px] py-2 text-right whitespace-nowrap">
                  <Button variant="secondary" size="sm" onClick={() => setItemDialog({ mode: 'edit', item: m })}>
                    Ubah
                  </Button>{' '}
                  <Button variant="danger" size="sm" onClick={() => setDel({ kind: 'item', item: m })}>
                    Hapus
                  </Button>
                </td>
              </tr>
            ))}
            {visible.length === 0 && (
              <tr>
                <td colSpan={6} className="px-[18px] py-8 text-center text-sm text-ink-muted">
                  {items.length ? 'Tidak ada menu yang cocok.' : 'Belum ada menu.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </Card>

      <ItemDialog target={itemDialog} cats={cats} defaultCat={filter !== 'all' ? filter : cats[0]?.id} onClose={() => setItemDialog(null)} onDone={after} />
      <CategoryDialog target={catDialog} onClose={() => setCatDialog(null)} onDone={after} />
      <Dialog
        open={!!del}
        onClose={() => setDel(null)}
        title={del?.kind === 'cat' ? `Hapus kategori ${del.cat.name}?` : `Hapus ${del?.kind === 'item' ? del.item.name : ''}?`}
        description={
          del?.kind === 'cat'
            ? 'Kategori hanya bisa dihapus bila sudah tidak punya menu.'
            : 'Menu hilang dari kasir setelah sinkron. Riwayat transaksi yang sudah ada tetap tersimpan.'
        }
      >
        <div className="flex gap-2">
          <Button variant="secondary" size="lg" className="flex-1" onClick={() => setDel(null)}>
            Batal
          </Button>
          <Button
            size="lg"
            className="flex-[2] bg-danger hover:bg-danger active:bg-danger"
            onClick={() => {
              const t = del
              setDel(null)
              if (t?.kind === 'cat') void run(() => container().admin.deleteCategory(t.cat.id))
              if (t?.kind === 'item') void run(() => container().admin.deleteMenuItem(t.item.id))
            }}
          >
            Hapus
          </Button>
        </div>
      </Dialog>
    </div>
  )
}

async function swapSort(cats: Category[], i: number, j: number) {
  const a = cats[i]
  const b = cats[j]
  // Urutan diberi ulang 1..n supaya tidak ada nilai sort yang kembar.
  const order = cats.map((c) => c.id)
  ;[order[i], order[j]] = [order[j], order[i]]
  const admin = container().admin
  await Promise.all(order.map((id, k) => (id === a.id || id === b.id || cats.find((c) => c.id === id)!.sort !== k + 1 ? admin.updateCategory(id, { sort: k + 1 }) : null)))
}

function IconButton({ label, icon, onClick, disabled, danger }: { label: string; icon: 'edit' | 'trash' | 'back'; onClick: () => void; disabled?: boolean; danger?: boolean }) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'flex size-11 cursor-pointer items-center justify-center rounded-control border-0 bg-transparent hover:bg-sunken active:bg-sunken disabled:cursor-not-allowed disabled:opacity-30',
        danger ? 'text-danger' : 'text-ink-soft',
      )}
    >
      <Icon name={icon} size={18} />
    </button>
  )
}

function CategoryDialog({ target, onClose, onDone }: { target: CatTarget | null; onClose: () => void; onDone: () => void }) {
  return (
    <Dialog open={!!target} onClose={onClose} title={target?.mode === 'edit' ? 'Ubah kategori' : 'Tambah kategori'}>
      {target && <CategoryForm key={target.mode === 'edit' ? target.cat.id : 'new'} target={target} onClose={onClose} onDone={onDone} />}
    </Dialog>
  )
}

function CategoryForm({ target, onClose, onDone }: { target: CatTarget; onClose: () => void; onDone: () => void }) {
  const [name, setName] = useState(target.mode === 'edit' ? target.cat.name : '')
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const r = categoryInputSchema.safeParse({ name, sort: target.mode === 'edit' ? target.cat.sort : 0 })
    if (!r.success) return setErr(r.error.issues[0].message)
    setBusy(true)
    try {
      const a = container().admin
      if (target.mode === 'edit') await a.updateCategory(target.cat.id, { name: r.data.name })
      else await a.createCategory(r.data)
      onDone()
      onClose()
    } catch (x) {
      setErr(errorMessage(x))
    } finally {
      setBusy(false)
    }
  }
  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
      <TextField label="Nama kategori" placeholder="Mis. Kopi" value={name} maxLength={30} onChange={(e) => setName(e.target.value)} error={err ?? undefined} autoFocus />
      <FormButtons onClose={onClose} busy={busy} label="Simpan" />
    </form>
  )
}

function ItemDialog({ target, cats, defaultCat, onClose, onDone }: { target: ItemTarget | null; cats: Category[]; defaultCat?: string; onClose: () => void; onDone: () => void }) {
  return (
    <Dialog open={!!target} onClose={onClose} title={target?.mode === 'edit' ? `Ubah ${target.item.name}` : 'Tambah menu'} className="max-w-[560px]">
      {target && <ItemForm key={target.mode === 'edit' ? target.item.id : 'new'} target={target} cats={cats} defaultCat={defaultCat} onClose={onClose} onDone={onDone} />}
    </Dialog>
  )
}

function ItemForm({ target, cats, defaultCat, onClose, onDone }: { target: ItemTarget; cats: Category[]; defaultCat?: string; onClose: () => void; onDone: () => void }) {
  const init: MenuItemInput =
    target.mode === 'edit'
      ? { categoryId: target.item.categoryId, name: target.item.name, price: target.item.price, onlinePrice: target.item.onlinePrice, available: target.item.available, addons: target.item.addons }
      : { categoryId: defaultCat ?? '', name: '', price: 0, onlinePrice: null, available: true, addons: [] }
  const [v, setV] = useState<MenuItemInput>(init)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const set = <K extends keyof MenuItemInput>(k: K, val: MenuItemInput[K]) => setV((x) => ({ ...x, [k]: val }))
  const setAddon = (i: number, patch: Partial<MenuItemInput['addons'][number]>) => set('addons', v.addons.map((a, k) => (k === i ? { ...a, ...patch } : a)))

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const r = menuItemInputSchema.safeParse(v)
    if (!r.success) {
      setErrors(Object.fromEntries(r.error.issues.map((i) => [i.path.join('.'), i.message])))
      return
    }
    setErrors({})
    setBusy(true)
    try {
      const a = container().admin
      if (target.mode === 'edit') await a.updateMenuItem(target.item.id, r.data)
      else await a.createMenuItem(r.data)
      onDone()
      onClose()
    } catch (x) {
      setErr(errorMessage(x))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
      <TextField label="Nama menu (tercetak di struk)" placeholder="Mis. Kopi Susu Gula Aren" value={v.name} maxLength={40} onChange={(e) => set('name', e.target.value)} error={errors.name} />
      <div className="flex flex-wrap gap-3">
        <div className="flex-[1_1_180px]">
          <SelectField label="Kategori" value={v.categoryId} onChange={(e) => set('categoryId', e.target.value)} error={errors.categoryId}>
            <option value="" disabled>
              Pilih kategori
            </option>
            {cats.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </SelectField>
        </div>
        <div className="flex-[1_1_180px]">
          <MoneyField label="Harga" value={v.price} onValueChange={(n) => set('price', n)} error={errors.price} />
        </div>
      </div>
      <Switch
        label="Harga ojol berbeda"
        hint="Untuk pesanan GoFood, GrabFood, ShopeeFood."
        checked={v.onlinePrice !== null}
        onChange={(on) => set('onlinePrice', on ? Math.round((v.price * 1.2) / 1000) * 1000 || null : null)}
      />
      {v.onlinePrice !== null && <MoneyField label="Harga ojol" value={v.onlinePrice} onValueChange={(n) => set('onlinePrice', n)} error={errors.onlinePrice} />}
      <Switch label="Tersedia" hint="Matikan bila stok habis. Menu tetap tampil di kasir, tapi tidak bisa dipilih." checked={v.available} onChange={(on) => set('available', on)} />

      <div className="flex flex-col gap-2">
        <span className="text-sm font-semibold">Add-on</span>
        {v.addons.map((a, i) => (
          <div key={a.id ?? i} className="flex items-start gap-2">
            <TextField
              wrapperClassName="flex-[2_1_0]"
              label={<span className="sr-only">Nama add-on {i + 1}</span>}
              placeholder="Mis. Extra shot"
              value={a.name}
              maxLength={30}
              onChange={(e) => setAddon(i, { name: e.target.value })}
              error={errors[`addons.${i}.name`]}
            />
            <div className="flex-[1_1_0]">
              <MoneyField label={<span className="sr-only">Harga add-on {i + 1}</span>} value={a.price} onValueChange={(n) => setAddon(i, { price: n })} />
            </div>
            <button
              type="button"
              aria-label={`Hapus add-on ${a.name || i + 1}`}
              onClick={() => set('addons', v.addons.filter((_, k) => k !== i))}
              className="flex size-12 flex-none cursor-pointer items-center justify-center rounded-control border-0 bg-transparent text-ink-muted hover:bg-sunken active:bg-sunken"
            >
              <Icon name="x" />
            </button>
          </div>
        ))}
        <Button variant="soft" size="sm" className="self-start" onClick={() => set('addons', [...v.addons, { name: '', price: 0 }])}>
          <Icon name="plus" size={16} /> Tambah add-on
        </Button>
      </div>
      {err && <ErrorBox text={err} />}
      <FormButtons onClose={onClose} busy={busy} label={target.mode === 'edit' ? 'Simpan perubahan' : 'Tambah menu'} />
    </form>
  )
}

function FormButtons({ onClose, busy, label }: { onClose: () => void; busy: boolean; label: string }) {
  return (
    <div className="flex gap-2">
      <Button variant="secondary" size="lg" className="flex-1" onClick={onClose}>
        Batal
      </Button>
      <Button type="submit" size="lg" className="flex-[2]" loading={busy}>
        {label}
      </Button>
    </div>
  )
}
