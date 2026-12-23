import { useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { PosDrawer } from './PosDrawer'
import { ThemeMenu } from '../../components/layout/ThemeMenu'
import { ProfileAttendanceDialog } from './ProfileAttendanceDialog'
import { ProductOptionsDialog, type ProductOptionsTarget } from './ProductOptionsDialog'
import { SaveOrderDialog, SavedOrdersDialog } from './SavedOrdersDialog'
import { BillSavedDialog, CancelBillDialog } from './BillDialogs'
import { HistoryDialog } from './HistoryDialog'
import { ManualKeypad } from './ManualKeypad'
import { DiscountDialog, type DiscountTarget } from './DiscountDialog'
import { MemberDialog } from './MemberDialog'
import { TablePicker } from './TablePicker'
import { Badge, Button, Dialog, Icon } from '../../components/ui'
import { useCartStore } from '../../stores/cart-store'
import { useCashierStore } from '../../stores/cashier-store'
import { useSessionStore } from '../../stores/session-store'
import { useSavedOrdersStore, type SavedOrder } from '../../stores/saved-orders-store'
import { useBillsStore } from '../../stores/bills-store'
import { useTaxStore } from '../../stores/tax-store'
import { addedItems, isBillChanged, type BillContent } from '@/domain/usecases/bill'
import type { Bill } from '@/domain/entities/bill'
import type { BillTicketInput } from '@/domain/receipt'
import { container } from '@/di/container'
import { calculateTotalsWithTaxes, isPriceChanged, lineDiscount, lineTotal } from '@/domain/usecases/calculate-totals'
import { priceFor, qtyOfMenuItem } from '@/domain/usecases/cart'
import { channelLabel, orderTypeLabel, type OrderLine, type OrderType } from '@/domain/entities/order'
import { groupsForItem } from '@/domain/usecases/addon-groups'
import { addonsForItem, type MenuItem } from '@/domain/entities/menu'
import { memberOnlyIds, pickableDiscounts } from '@/domain/entities/discount'
import { defaultMemberSettings } from '@/domain/entities/member'
import { activeChannels, defaultPaymentSettings } from '@/domain/entities/payment-settings'
import { defaultReceiptSettings } from '@/domain/entities/receipt-settings'
import { defaultOutletProfile } from '@/domain/entities/outlet-profile'
import { formatRupiah } from '@/core/lib/money'
import { cn } from '@/core/lib/cn'
import { useCartBill } from '../../hooks/useCartBill'
import { useKasirTouchMode } from '../../hooks/useKasirTouchMode'
import { useBilingual, useT } from '../../i18n/useT'

type ModeTab = 'manual' | 'produk' | 'favorit'

const tints = [
  'bg-[#F3E7DA] text-[#7A4A1E]',
  'bg-brand-soft text-brand-hover',
  'bg-[#FBE9E2] text-[#9A3412]',
  'bg-[#FDF3D8] text-[#7C5A06]',
]
const allOrderTypes = (Object.keys(orderTypeLabel) as OrderType[]).map((v) => ({ value: v, label: orderTypeLabel[v] }))

function initialsOf(name: string) {
  const words = name.trim().split(/\s+/).filter(Boolean)
  if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase()
  return name.slice(0, 2).toUpperCase() || '?'
}

/**
 * Layar Kasir terpadu khusus Tablet & PC (ref. QASIR + Satu Inti UI):
 * - Tinggi terkunci penuh 1 layar (md:h-dvh md:overflow-hidden) -> 0 scroll halaman luar!
 * - Kiri: header 1 baris (☰, profil interaktif, cari produk, riwayat, tersimpan), tab Manual/Produk/Favorit, dropdown kategori, grid seragam tanpa harga.
 * - Kanan: toolbar 1 baris (dropdown tipe pesanan, ikon meja/member/diskon, Hapus dgn konfirmasi), daftar keranjang bisa klik-ubah, footer sticky Total lipat + Simpan & Bayar.
 */
export function PosPage() {
  useKasirTouchMode()
  const t = useT()
  const bi = useBilingual()
  const navigate = useNavigate()
  const arrivalNotice = (useLocation().state as { notice?: string } | null)?.notice ?? null
  const orderTypeText = (v: OrderType) =>
    v === 'dine_in' ? bi('Makan di sini', 'Dine-in') : v === 'take_away' ? bi('Bawa pulang', 'Takeaway') : bi('Ojek online', 'Online delivery')
  const c = container()

  const categories = useLiveQuery(() => c.catalog.categories(), []) ?? []
  const menuRaw = useLiveQuery(() => c.catalog.menuItems(), [])
  const menu = useMemo(() => menuRaw ?? [], [menuRaw])
  const settings = useLiveQuery(() => c.catalog.receiptSettings(), []) ?? defaultReceiptSettings
  const outlet = useLiveQuery(() => c.catalog.outletProfile(), []) ?? defaultOutletProfile()
  const payment = useLiveQuery(() => c.catalog.paymentSettings(), []) ?? defaultPaymentSettings
  const tables = useLiveQuery(() => c.catalog.tables(), []) ?? []
  const sharedAddons = useLiveQuery(() => c.catalog.sharedAddons(), []) ?? []
  const addonGroups = useLiveQuery(() => c.catalog.addonGroups(), []) ?? []
  const discountsRaw = useLiveQuery(() => c.catalog.discounts(), [])
  const discounts = useMemo(() => discountsRaw ?? [], [discountsRaw])
  const members = useLiveQuery(() => c.members.list(), []) ?? []
  const memberSettings = useLiveQuery(() => c.members.settings(), []) ?? defaultMemberSettings
  const recentOrdersRaw = useLiveQuery(() => c.orders.recent(80), [])
  const recentOrders = useMemo(() => recentOrdersRaw ?? [], [recentOrdersRaw])

  const tenant = useSessionStore((s) => s.auth?.tenant.name ?? 'Laris')
  const cashier = useCashierStore((s) => s.cashier)
  const cart = useCartStore()
  const savedStore = useSavedOrdersStore()
  const billsStore = useBillsStore()
  const taxRules = useTaxStore((s) => s.rules)

  const channels = activeChannels(payment).map((v) => ({ value: v, label: channelLabel[v] }))
  const orderTypes = allOrderTypes.filter((o) => o.value !== 'online' || (!cart.bill && (channels.length > 0 || cart.orderType === 'online')))

  // UI state
  const [tab, setTab] = useState<ModeTab>('produk')
  const [cat, setCat] = useState<string>('all')
  const [q, setQ] = useState('')
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)
  const [historyOpen, setHistoryOpen] = useState(false)
  const [savedListOpen, setSavedListOpen] = useState(false)
  const [saveDialogOpen, setSaveDialogOpen] = useState(false)
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false)
  const [memberOpen, setMemberOpen] = useState(false)
  const [discountDialog, setDiscountDialog] = useState<DiscountTarget | null>(null)
  const [productTarget, setProductTarget] = useState<ProductOptionsTarget | null>(null)
  const [breakdownOpen, setBreakdownOpen] = useState(false)
  const [orderTypeMenuOpen, setOrderTypeMenuOpen] = useState(false)
  const [toast, setToast] = useState<string | null>(arrivalNotice)
  const [cancelTarget, setCancelTarget] = useState<Bill | null>(null)
  const [savedTicket, setSavedTicket] = useState<BillTicketInput | null>(null)

  const orderTypeRef = useRef<HTMLDivElement>(null)
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const showToast = (msg: string) => {
    setToast(msg)
    if (toastTimer.current) clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => setToast(null), 2400)
  }

  useCartBill(showToast)
  useEffect(() => {
    if (!arrivalNotice) return
    navigate('.', { replace: true, state: null })
    toastTimer.current = setTimeout(() => setToast(null), 4000)
    // Hanya sekali saat halaman dibuka.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (!orderTypeMenuOpen) return
    const onDown = (e: PointerEvent) => {
      if (!orderTypeRef.current?.contains(e.target as Node)) setOrderTypeMenuOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOrderTypeMenuOpen(false)
    }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [orderTypeMenuOpen])

  // Favorit: urutkan dari menu paling sering dipesan (fallback ke menu yang tersedia jika belum ada riwayat).
  const favoriteIds = useMemo(() => {
    const counts = new Map<string, number>()
    for (const o of recentOrders) {
      for (const l of o.lines) {
        if (l.menuItemId) counts.set(l.menuItemId, (counts.get(l.menuItemId) ?? 0) + l.qty)
      }
    }
    if (counts.size > 0) {
      return new Set(
        [...counts.entries()]
          .sort((a, b) => b[1] - a[1])
          .slice(0, 8)
          .map(([id]) => id),
      )
    }
    return new Set(menu.filter((m) => m.available).slice(0, 6).map((m) => m.id))
  }, [recentOrders, menu])

  const visible = useMemo(() => {
    const kw = q.trim().toLowerCase()
    return menu.filter((m) => {
      if (tab === 'favorit' && !favoriteIds.has(m.id)) return false
      if (cat !== 'all' && m.categoryId !== cat) return false
      if (kw && !m.name.toLowerCase().includes(kw)) return false
      return true
    })
  }, [menu, tab, favoriteIds, cat, q])

  const tintOf = (categoryId: string) => tints[Math.max(0, categories.findIndex((x) => x.id === categoryId)) % tints.length]
  const totals = calculateTotalsWithTaxes(cart.lines, settings.roundTo100, cart.orderType, cart.orderDiscount, taxRules)
  const itemsTotal = totals.subtotal + totals.discount
  const totalQty = cart.lines.reduce((s, l) => s + l.qty, 0)
  const online = cart.orderType === 'online'
  const needChannel = online && !cart.channel

  // Pesanan ojol dibayar lewat aplikasi mitra, jadi tetap memakai Simpan biasa.
  const saveAsBill = !!cart.bill || (payment.openBillOn && !online)
  const billContent = (): BillContent | null =>
    cart.orderType === 'online'
      ? null
      : { lines: cart.lines, table: cart.table, orderType: cart.orderType, orderDiscount: cart.orderDiscount, member: cart.member }
  const billChanged = () => {
    const content = billContent()
    return !!cart.bill && !!content && isBillChanged(cart.bill, content)
  }
  const waitingCount = billsStore.bills.length + savedStore.orders.length

  const itemDiscounts = useMemo(() => pickableDiscounts(discounts, 'item', !!cart.member), [discounts, cart.member])

  const openAddProduct = (m: MenuItem) => {
    if (!m.available) return
    setProductTarget({
      mode: 'add',
      item: m,
      basePrice: priceFor(m, cart.orderType),
      availableAddons: addonsForItem(m, sharedAddons),
      groups: groupsForItem(m, addonGroups),
    })
  }

  const openEditLine = (line: OrderLine) => {
    const menuItem = line.menuItemId ? menu.find((m) => m.id === line.menuItemId) : undefined
    const basePrice = menuItem ? priceFor(menuItem, cart.orderType) : (line.menuPrice ?? line.unitPrice)
    setProductTarget({
      mode: 'edit',
      line,
      basePrice,
      availableAddons: addonsForItem(menuItem, sharedAddons),
      groups: groupsForItem(menuItem, addonGroups, line.addons),
    })
  }

  const commitSaveOrder = (customerName: string, isMember: boolean) => {
    savedStore.save({
      customerName,
      isMember,
      lines: cart.lines,
      orderType: cart.orderType,
      channel: cart.channel,
      table: cart.table,
      orderDiscount: cart.orderDiscount,
      member: cart.member,
    }, cashier?.id)
    cart.clear()
    setBreakdownOpen(false)
    showToast(`Tersimpan atas nama "${customerName}"`)
  }

  const saveBill = (customerName: string) => {
    const content = billContent()
    if (!content) return
    const base = cart.bill
    const added = addedItems(base?.lines ?? [], content.lines)
    const bill = base
      ? billsStore.update(base, content, cashier?.id ?? null)
      : billsStore.open({ ...content, customerName }, cashier?.id ?? null)
    cart.clear()
    setBreakdownOpen(false)
    if (added.length) {
      setSavedTicket({ customerName: bill.customerName, table: bill.table, orderType: bill.orderType, lines: added, addition: !!base })
    } else showToast(`Bill "${bill.customerName}" tersimpan`)
  }

  const handleOpenBill = (bill: Bill) => {
    if (cart.bill?.id === bill.id) return setSavedListOpen(false)
    if (cart.bill ? billChanged() : cart.lines.length > 0) {
      setSavedListOpen(false)
      return showToast('Simpan atau hapus dulu pesanan yang ada di keranjang')
    }
    cart.loadBill(bill)
    setSavedListOpen(false)
    showToast(`Bill "${bill.customerName}" dibuka`)
  }

  const handleCancelBill = (bill: Bill, reason: string) => {
    if (cart.bill?.id === bill.id) cart.clear()
    billsStore.cancel(bill, reason, cashier?.id ?? null)
    setCancelTarget(null)
    showToast(`Bill "${bill.customerName}" dibatalkan`)
  }

  const closeBill = () => {
    cart.clear()
    setBreakdownOpen(false)
  }

  const handleSaveClick = () => {
    if (cart.lines.length === 0) return
    if (cart.bill) return saveBill(cart.bill.customerName)
    if (saveAsBill) return setSaveDialogOpen(true)
    if (cart.member) {
      commitSaveOrder(cart.member.name, true)
    } else {
      setSaveDialogOpen(true)
    }
  }

  const handleLoadSaved = (order: SavedOrder) => {
    if (billChanged()) {
      setSavedListOpen(false)
      return showToast('Simpan dulu perubahan bill yang sedang dibuka')
    }
    cart.loadDraft({
      lines: order.lines,
      orderType: order.orderType,
      channel: order.channel,
      table: order.table,
      orderDiscount: order.orderDiscount,
      member: order.member,
      savedOrderId: order.id,
    })
    savedStore.remove(order.id, 'loaded')
    setSavedListOpen(false)
    showToast(`Pesanan "${order.customerName}" dimuat ke keranjang`)
  }

  const activeMetaCount = (cart.bill ? 1 : 0) + (cart.table ? 1 : 0) + (cart.member ? 1 : 0) + (cart.orderDiscount ? 1 : 0) + (online ? 1 : 0)

  return (
    <div className="flex min-h-dvh flex-col bg-card md:h-dvh md:flex-row md:overflow-hidden">
      {/* LEFT COLUMN: CATALOG / MANUAL KEYPAD */}
      <section className="flex min-h-0 min-w-0 flex-1 flex-col border-b border-line bg-card md:border-r md:border-b-0">
        {/* Compact 1-row Left Header (56px) */}
        <header className="flex h-14 flex-none items-center gap-2 border-b border-line-soft px-3 pt-[env(safe-area-inset-top)] lg:gap-2.5 lg:px-4">
          <button
            type="button"
            aria-label="Buka menu navigasi"
            onClick={() => setDrawerOpen(true)}
            className="flex size-10 flex-none cursor-pointer items-center justify-center rounded-control border-0 bg-transparent text-ink hover:bg-sunken active:bg-sunken"
          >
            <Icon name="menu" size={20} />
          </button>

          {/* Interactive Profile Button -> Pop-up Profil & Absensi */}
          <button
            type="button"
            onClick={() => setProfileOpen(true)}
            title="Profil petugas & absensi"
            className="flex flex-none cursor-pointer items-center gap-2 rounded-control border-0 bg-transparent px-1.5 py-1 text-left transition hover:bg-sunken active:bg-sunken"
          >
            <span className="flex size-8 flex-none items-center justify-center rounded-full bg-core-soft text-xs font-extrabold text-core">
              {initialsOf(cashier?.name ?? tenant)}
            </span>
            <span className="hidden max-w-[120px] flex-col leading-tight sm:flex">
              <span className="truncate text-[13px] font-extrabold text-ink">{tenant}</span>
              <span className="truncate text-[11px] text-ink-muted">
                {cashier ? `${cashier.name} · ${t(`role.${cashier.role}`)}` : t('role.kasir')}
              </span>
            </span>
            <Icon name="chevronDown" size={14} className="hidden text-ink-muted sm:block" />
          </button>

          {/* Inline Search Bar */}
          <label className="flex h-10 min-w-[60px] flex-1 items-center gap-2 rounded-control bg-sunken px-3">
            <Icon name="search" size={16} className="flex-none text-ink-muted" />
            <span className="sr-only">Cari produk</span>
            <input
              value={q}
              onChange={(e) => {
                setQ(e.target.value)
                if (tab === 'manual' && e.target.value) setTab('produk')
              }}
              type="search"
              enterKeyHint="search"
              placeholder={bi('Cari produk...', 'Search products...')}
              className="h-full min-w-0 flex-1 border-0 bg-transparent text-sm text-ink placeholder-ink-muted outline-none"
            />
            {q && (
              <button
                type="button"
                aria-label="Hapus pencarian"
                onClick={() => setQ('')}
                className="-mr-1 flex size-8 flex-none cursor-pointer items-center justify-center rounded-control border-0 bg-transparent text-ink-muted hover:bg-card"
              >
                <Icon name="x" size={15} />
              </button>
            )}
          </label>

          {/* Riwayat Transaksi (icon-only) */}
          <button
            type="button"
            aria-label="Riwayat transaksi"
            title="Riwayat transaksi"
            onClick={() => setHistoryOpen(true)}
            className="flex size-10 flex-none cursor-pointer items-center justify-center rounded-control border border-line bg-card text-ink hover:bg-page active:bg-sunken"
          >
            <Icon name="history" size={18} />
          </button>

          {/* Transaksi Tersimpan (icon-only + badge count) */}
          <button
            type="button"
            aria-label={payment.openBillOn ? 'Bill dan transaksi tersimpan' : 'Transaksi tersimpan'}
            title={payment.openBillOn ? 'Bill dan transaksi tersimpan' : 'Transaksi tersimpan'}
            onClick={() => setSavedListOpen(true)}
            className="relative flex size-10 flex-none cursor-pointer items-center justify-center rounded-control border border-line bg-card text-ink hover:bg-page active:bg-sunken"
          >
            <Icon name="receipt" size={18} />
            {waitingCount > 0 && (
              <span className="absolute -top-1.5 -right-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-core px-1 text-[11px] font-extrabold text-white ring-2 ring-card">
                {waitingCount}
              </span>
            )}
          </button>

          {/* Tema langsung di header, supaya kasir tidak perlu membuka menu samping */}
          <ThemeMenu className="size-10 text-ink" />
        </header>

        {/* Mode Tabs (Manual | Produk | Favorit) + Category Dropdown */}
        <div className="flex flex-none flex-col gap-2.5 px-3 pt-3 pb-2 lg:px-4">
          <div className="grid grid-cols-3 rounded-control bg-sunken p-1 text-[13px] font-bold" role="tablist" aria-label="Mode input">
            {(
              [
                ['manual', 'Manual'],
                ['produk', bi('Produk', 'Products')],
                ['favorit', bi('Favorit', 'Favorites')],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                role="tab"
                aria-selected={tab === value}
                onClick={() => setTab(value)}
                className={cn(
                  'h-9 cursor-pointer rounded-[8px] border-0 transition select-none',
                  tab === value ? 'bg-card text-ink shadow-[0_1px_2px_rgba(23,20,43,0.12)]' : 'bg-transparent text-ink-muted hover:text-ink',
                )}
              >
                {label}
              </button>
            ))}
          </div>

          {tab !== 'manual' && (
            <div className="relative">
              <select
                aria-label="Filter kategori"
                value={cat}
                onChange={(e) => setCat(e.target.value)}
                className="h-10 w-full cursor-pointer appearance-none rounded-control border border-line bg-card pr-9 pl-3 text-[13px] font-semibold text-ink outline-none focus:border-brand"
              >
                <option value="all">{bi('Semua Kategori', 'All Categories')} ({menu.length})</option>
                {categories.map((k) => (
                  <option key={k.id} value={k.id}>
                    {k.name} ({menu.filter((m) => m.categoryId === k.id).length})
                  </option>
                ))}
              </select>
              <Icon name="chevronDown" size={16} className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-ink-muted" />
            </div>
          )}
        </div>

        {/* Catalog Grid OR Manual Calculator Keypad */}
        <div className="scroll-touch flex min-h-0 flex-1 flex-col px-3 pb-3 lg:px-4">
          {tab === 'manual' ? (
            <ManualKeypad
              onAddManual={({ name, price, note }) => {
                cart.addCustomItem({ name, price, qty: 1, note })
                showToast(`"${name}" ditambahkan ke keranjang`)
              }}
            />
          ) : (
            <div className="grid auto-rows-min grid-cols-2 gap-2.5 pt-0.5 md:grid-cols-3 xl:grid-cols-4">
              {visible.map((m) => {
                const qty = qtyOfMenuItem(cart.lines, m.id)
                return (
                  <button
                    key={m.id}
                    type="button"
                    disabled={!m.available}
                    title={m.name}
                    onClick={() => openAddProduct(m)}
                    className={cn(
                      'flex h-[104px] cursor-pointer flex-col justify-between overflow-hidden rounded-card border p-3 text-left transition select-none active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-55 disabled:active:scale-100',
                      qty ? 'border-2 border-brand bg-brand-soft/45' : 'border-line bg-card hover:bg-page active:bg-sunken',
                    )}
                  >
                    <div className="flex w-full flex-none items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <span
                          className={cn(
                            'flex size-9 flex-none items-center justify-center rounded-[9px] text-xs font-extrabold',
                            tintOf(m.categoryId),
                          )}
                          aria-hidden="true"
                        >
                          {initialsOf(m.name)}
                        </span>
                        {!m.available && (
                          <span className="flex-none rounded-badge bg-danger-soft px-2 py-0.5 text-[11px] font-bold text-danger">
                            {bi('Habis', 'Sold out')}
                          </span>
                        )}
                      </div>
                      {qty > 0 && (
                        <span
                          className="flex size-6 flex-none items-center justify-center rounded-full bg-brand text-xs font-extrabold text-white"
                          aria-label={`${qty} di pesanan`}
                        >
                          {qty}
                        </span>
                      )}
                    </div>
                    <span className="line-clamp-2 text-[13px] leading-[1.3] font-bold text-ink">{m.name}</span>
                  </button>
                )
              })}
              {visible.length === 0 && (
                <p className="col-span-full m-0 py-10 text-center text-sm text-ink-muted">
                  Menu tidak ditemukan. Gunakan tab <strong>Manual</strong> untuk item di luar menu.
                </p>
              )}
            </div>
          )}
        </div>
      </section>

      {/* RIGHT COLUMN: CART PANEL (Sticky header & footer, internal scroll list) */}
      <aside
        aria-label="Keranjang pesanan"
        className="flex min-h-[420px] flex-col bg-card md:h-full md:min-h-0 md:w-[360px] md:flex-none lg:w-[385px] xl:w-[415px]"
      >
        {/* Compact 1-row Right Toolbar (56px) */}
        <div className="flex h-14 flex-none items-center justify-between gap-1.5 border-b border-line-soft px-3">
          <div className="flex min-w-0 items-center gap-1.5">
            {/* Order Type Dropdown */}
            <div ref={orderTypeRef} className="relative flex-none">
              <button
                type="button"
                aria-haspopup="listbox"
                aria-expanded={orderTypeMenuOpen}
                onClick={() => setOrderTypeMenuOpen((v) => !v)}
                className="flex h-9 cursor-pointer items-center gap-1 rounded-[9px] border-0 bg-brand-soft px-2.5 text-xs font-bold text-brand transition active:scale-95"
              >
                <span>{orderTypeText(cart.orderType)}</span>
                <Icon
                  name="chevronDown"
                  size={13}
                  className={cn('transition-transform', orderTypeMenuOpen && 'rotate-180')}
                />
              </button>
              {orderTypeMenuOpen && (
                <div
                  role="listbox"
                  className="absolute top-[calc(100%+6px)] left-0 z-30 flex w-44 flex-col rounded-card border border-line bg-card py-1 shadow-xl"
                >
                  {orderTypes.map((opt) => {
                    const active = opt.value === cart.orderType
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        role="option"
                        aria-selected={active}
                        onClick={() => {
                          cart.setOrderType(opt.value, menu)
                          setOrderTypeMenuOpen(false)
                        }}
                        className={cn(
                          'flex w-full cursor-pointer items-center justify-between border-0 px-3 py-2.5 text-left text-xs font-bold transition',
                          active ? 'bg-brand-soft text-brand' : 'bg-transparent text-ink hover:bg-page',
                        )}
                      >
                        <span>{opt.label}</span>
                        {active && <Icon name="check" size={14} />}
                      </button>
                    )
                  })}
                </div>
              )}
            </div>

            {/* Pilih Meja (icon-only, opens original TablePicker pop-up) */}
            {cart.orderType === 'dine_in' && (
              <TablePicker trigger="icon" tables={tables} value={cart.table} onChange={cart.setTable} />
            )}

            {/* Pilih Member (icon-only, opens original MemberDialog pop-up) */}
            <button
              type="button"
              aria-label={cart.member ? `Member ${cart.member.name}` : 'Pilih member'}
              title={cart.member ? `Member: ${cart.member.name}` : 'Pilih member'}
              onClick={() => setMemberOpen(true)}
              className={cn(
                'flex size-9 flex-none cursor-pointer items-center justify-center rounded-[9px] border transition active:scale-95',
                cart.member ? 'border-core bg-core-soft text-core' : 'border-line bg-card text-ink-soft hover:bg-page active:bg-sunken',
              )}
            >
              <Icon name="star" size={16} />
            </button>

            {/* Diskon Pesanan (icon-only, opens original DiscountDialog pop-up) */}
            <button
              type="button"
              aria-label="Diskon pesanan"
              title="Diskon pesanan"
              onClick={() => setDiscountDialog({ kind: 'order', base: itemsTotal, current: cart.orderDiscount })}
              className={cn(
                'flex size-9 flex-none cursor-pointer items-center justify-center rounded-[9px] border transition active:scale-95',
                cart.orderDiscount
                  ? 'border-success bg-success-soft text-success'
                  : 'border-line bg-card text-ink-soft hover:bg-page active:bg-sunken',
              )}
            >
              <Icon name="tag" size={16} />
            </button>
          </div>

          {/* Hapus button (opens confirmation warning pop-up) */}
          <button
            type="button"
            disabled={cart.lines.length === 0 && !cart.bill}
            onClick={() => (cart.bill && !billChanged() ? closeBill() : setClearConfirmOpen(true))}
            className="h-9 flex-none cursor-pointer rounded-[9px] border border-line bg-card px-3 text-xs font-bold text-ink-soft transition hover:border-danger hover:bg-danger-soft hover:text-danger disabled:cursor-not-allowed disabled:opacity-40"
          >
            {cart.bill ? 'Tutup' : 'Hapus'}
          </button>
        </div>

        {/* Slim active badges strip (Meja / Member / Diskon / Kanal Ojol) */}
        {activeMetaCount > 0 && (
          <div className="flex flex-none flex-wrap items-center gap-1.5 border-b border-line-soft bg-page px-3 py-1.5 text-[11px]">
            {cart.bill && (
              <span className="max-w-full truncate rounded-badge bg-warning-soft px-2 py-0.5 font-bold text-warning">Bill {cart.bill.customerName}</span>
            )}
            {cart.table && (
              <span className="rounded-badge bg-brand-soft px-2 py-0.5 font-bold text-brand">Meja {cart.table}</span>
            )}
            {cart.member && (
              <span className="rounded-badge bg-core-soft px-2 py-0.5 font-bold text-core">★ {cart.member.name}</span>
            )}
            {cart.orderDiscount && (
              <span className="rounded-badge bg-success-soft px-2 py-0.5 font-bold text-success">
                {cart.orderDiscount.name}
              </span>
            )}
            {online && channels.length > 0 && (
              <div className="flex w-full items-center gap-1 pt-0.5">
                {channels.map((ch) => (
                  <button
                    key={ch.value}
                    type="button"
                    onClick={() => cart.setChannel(ch.value)}
                    className={cn(
                      'h-7 flex-1 cursor-pointer rounded-badge border text-[11px] font-bold transition',
                      cart.channel === ch.value
                        ? 'border-brand bg-brand text-white'
                        : 'border-line bg-card text-ink-soft hover:bg-sunken',
                    )}
                  >
                    {ch.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Cart Lines (internal scroll only) */}
        <div className="scroll-touch flex min-h-0 flex-1 flex-col">
          {cart.lines.length === 0 ? (
            <div className="m-auto flex flex-col items-center gap-2 px-6 py-8 text-center">
              <div className="flex size-14 items-center justify-center rounded-2xl bg-page text-ink-muted">
                <Icon name="cartPlus" size={28} />
              </div>
              <div className="text-sm font-extrabold text-ink">{bi('Keranjang Masih Kosong', 'Cart is Empty')}</div>
              <p className="m-0 text-xs leading-relaxed text-ink-muted">
                {bi(
                  'Ketuk produk di sebelah kiri atau gunakan tab Manual untuk menambah pesanan.',
                  'Tap a product on the left or use the Manual tab to add an item.',
                )}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-line-soft">
              {cart.lines.map((l) => {
                const disc = lineDiscount(l)
                return (
                  <div
                    key={l.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => openEditLine(l)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        openEditLine(l)
                      }
                    }}
                    className="flex cursor-pointer flex-col gap-1 px-3.5 py-2.5 transition hover:bg-brand-soft/30 active:bg-sunken"
                    title="Ketuk untuk ubah add-on, diskon, harga nego, atau catatan"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="flex flex-wrap items-center gap-1 text-[13px] leading-tight font-bold text-ink">
                        {l.name}
                        {l.isCustom && <Badge tone="brand">MANUAL</Badge>}
                      </span>
                      <span className="flex-none text-[13px] font-bold whitespace-nowrap text-ink">
                        {formatRupiah(lineTotal(l))}
                      </span>
                    </div>

                    {l.addons.length > 0 && (
                      <div className="text-[11px] text-ink-muted">
                        {l.addons.map((a) => `+ ${a.name}${a.price ? ` (${formatRupiah(a.price)})` : ''}`).join(', ')}
                      </div>
                    )}

                    {l.note && (
                      <div className="self-start rounded-badge bg-page px-2 py-0.5 text-[11px] italic text-ink-soft">
                        “{l.note}”
                      </div>
                    )}

                    {l.discount && disc > 0 && (
                      <div className="text-[11px] font-semibold text-success">
                        Diskon {l.discount.name} (−{formatRupiah(disc)})
                      </div>
                    )}

                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <span className="flex flex-wrap items-center gap-1 text-xs text-ink-muted">
                        <span>{formatRupiah(l.unitPrice)}</span>
                        {isPriceChanged(l) && (
                          <>
                            <s className="text-[11px] opacity-65">{formatRupiah(l.menuPrice ?? 0)}</s>
                            <span className="text-[11px] font-bold text-warning">nego</span>
                          </>
                        )}
                        <span className="text-[11px] font-semibold text-brand">· Ubah</span>
                      </span>

                      <div
                        className="flex flex-none items-center gap-1.5"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          aria-label={`Kurangi ${l.name}`}
                          onClick={() => cart.changeQty(l.id, -1)}
                          className="flex size-8 cursor-pointer items-center justify-center rounded-[8px] border-0 bg-sunken text-ink active:scale-95"
                        >
                          <Icon name="minus" size={14} />
                        </button>
                        <span className="w-5 text-center text-[13px] font-extrabold text-ink">{l.qty}</span>
                        <button
                          type="button"
                          aria-label={`Tambah ${l.name}`}
                          onClick={() => cart.changeQty(l.id, 1)}
                          className="flex size-8 cursor-pointer items-center justify-center rounded-[8px] border-0 bg-brand-soft text-brand active:scale-95"
                        >
                          <Icon name="plus" size={14} />
                        </button>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {/* Collapsible Breakdown Drawer (opens upwards above Total row, never pushes Bayar off-screen) */}
        {breakdownOpen && (
          <div className="flex flex-none flex-col gap-1 border-t border-line bg-page px-4 py-2.5 text-xs">
            <Row label="Subtotal" value={formatRupiah(itemsTotal)} />
            {cart.orderDiscount && totals.discount > 0 && (
              <div className="flex justify-between font-semibold text-success">
                <span>Diskon ({cart.orderDiscount.name})</span>
                <span>−{formatRupiah(totals.discount)}</span>
              </div>
            )}
            {online && totalQty > 0 ? (
              <div className="flex justify-between text-ink-muted italic">
                <span>Pajak &amp; layanan</span>
                <span>Bebas pajak (Ojek online)</span>
              </div>
            ) : (
              totals.taxBreakdown.map((tb) =>
                tb.included ? (
                  <div key={tb.taxId} className="flex justify-between text-ink-muted">
                    <span>
                      {tb.name} {tb.pct}% (termasuk)
                    </span>
                    <span>{formatRupiah(tb.amount)}</span>
                  </div>
                ) : (
                  <Row key={tb.taxId} label={`${tb.name} ${tb.pct}%`} value={formatRupiah(tb.amount)} />
                ),
              )
            )}
            {totals.rounding !== 0 && (
              <Row
                label="Pembulatan Rp100"
                value={`${totals.rounding > 0 ? '+' : '−'}${formatRupiah(Math.abs(totals.rounding))}`}
              />
            )}
          </div>
        )}

        {/* Sticky Checkout Footer (ALWAYS visible without page scroll!) */}
        <div className="flex flex-none flex-col gap-2.5 border-t border-line bg-card px-3.5 pt-2.5 pb-[max(12px,env(safe-area-inset-bottom))]">
          <button
            type="button"
            onClick={() => setBreakdownOpen((v) => !v)}
            aria-expanded={breakdownOpen}
            className="flex w-full cursor-pointer items-center justify-between border-0 bg-transparent p-0 text-left"
          >
            <span className="flex items-center gap-1.5 text-sm font-bold text-ink">
              <span>Total ({totalQty})</span>
              <Icon
                name="chevronDown"
                size={16}
                className={cn('text-ink-muted transition-transform', !breakdownOpen && 'rotate-180')}
              />
            </span>
            <span className="text-[20px] font-extrabold tracking-tight text-ink">{formatRupiah(totals.total)}</span>
          </button>

          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="lg"
              className={cn('flex-none', saveAsBill ? 'w-[128px] px-2' : 'w-[110px]')}
              disabled={cart.lines.length === 0}
              onClick={handleSaveClick}
            >
              {cart.bill ? bi('Simpan bill', 'Save bill') : saveAsBill ? bi('Buka bill', 'Open bill') : t('common.save')}
            </Button>
            <Button
              size="lg"
              className="flex-1"
              disabled={cart.lines.length === 0 || needChannel}
              onClick={() => navigate('/kasir/bayar')}
            >
              {needChannel
                ? bi('Pilih kanal ojol', 'Select delivery app')
                : totalQty > 0
                  ? `${bi('Bayar', 'Pay')} ${formatRupiah(totals.total)}`
                  : bi('Bayar', 'Pay')}
            </Button>
          </div>
        </div>
      </aside>

      {/* DRAWER & DIALOGS */}
      <PosDrawer open={drawerOpen} onClose={() => setDrawerOpen(false)} />

      <ProfileAttendanceDialog open={profileOpen} onClose={() => setProfileOpen(false)} onToast={showToast} />

      <ProductOptionsDialog
        target={productTarget}
        itemDiscounts={itemDiscounts}
        onClose={() => setProductTarget(null)}
        onAdd={(payload) => cart.addConfiguredMenuItem(payload)}
        onUpdate={(lineId, payload) => cart.updateLine(lineId, payload)}
        onDelete={(lineId) => cart.removeLine(lineId)}
      />

      <SaveOrderDialog
        open={saveDialogOpen}
        asBill={saveAsBill}
        defaultName={cart.table ? `Meja ${cart.table}` : saveAsBill ? (cart.member?.name ?? '') : ''}
        onClose={() => setSaveDialogOpen(false)}
        onConfirm={(name) => (saveAsBill ? saveBill(name) : commitSaveOrder(name, false))}
      />

      <SavedOrdersDialog
        open={savedListOpen}
        openBillOn={payment.openBillOn}
        bills={billsStore.bills}
        onOpenBill={handleOpenBill}
        onCancelBill={(b) => {
          setSavedListOpen(false)
          setCancelTarget(b)
        }}
        orders={savedStore.orders}
        settings={settings}
        onClose={() => setSavedListOpen(false)}
        onLoad={handleLoadSaved}
        onDelete={(id) => savedStore.remove(id, 'deleted')}
      />

      <CancelBillDialog bill={cancelTarget} onClose={() => setCancelTarget(null)} onConfirm={handleCancelBill} />
      <BillSavedDialog ticket={savedTicket} onClose={() => setSavedTicket(null)} />

      <HistoryDialog
        open={historyOpen}
        settings={settings}
        outlet={outlet}
        onClose={() => setHistoryOpen(false)}
        onToast={showToast}
      />

      <DiscountDialog
        target={discountDialog}
        presets={pickableDiscounts(discounts, discountDialog?.kind === 'order' ? 'order' : 'item', !!cart.member)}
        cashierName={cashier?.name ?? 'kasir'}
        onClose={() => setDiscountDialog(null)}
        onApply={(target, d) => (target.kind === 'order' ? cart.setOrderDiscount(d) : cart.setLineDiscount(target.lineId, d))}
      />

      <MemberDialog
        open={memberOpen}
        members={members}
        settings={memberSettings}
        current={cart.member}
        onClose={() => setMemberOpen(false)}
        onPick={(m) => cart.setMember(m, memberOnlyIds(discounts))}
      />

      {/* Konfirmasi Hapus Keranjang */}
      <Dialog
        open={clearConfirmOpen}
        onClose={() => setClearConfirmOpen(false)}
        title={cart.bill ? 'Tutup tanpa menyimpan?' : 'Hapus semua pesanan?'}
        description={
          cart.bill
            ? `Perubahan pada bill "${cart.bill.customerName}" tidak disimpan. Bill-nya sendiri tetap ada dan belum dibayar.`
            : `Yakin ingin menghapus ${totalQty} item pesanan dari keranjang? Tindakan ini tidak bisa dibatalkan.`
        }
        className="max-w-[400px]"
      >
        <div className="flex gap-2">
          <Button variant="secondary" size="lg" className="flex-1" onClick={() => setClearConfirmOpen(false)}>
            Batal
          </Button>
          <Button
            variant="danger"
            size="lg"
            className="flex-1"
            onClick={() => {
              cart.clear()
              setBreakdownOpen(false)
              setClearConfirmOpen(false)
              showToast(cart.bill ? `Bill "${cart.bill.customerName}" ditutup, perubahan tidak disimpan` : 'Keranjang telah dikosongkan')
            }}
          >
            {cart.bill ? 'Ya, tutup' : 'Ya, hapus'}
          </Button>
        </div>
      </Dialog>

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-control bg-brand-surface px-4 py-2.5 text-xs font-bold text-white shadow-xl"
        >
          {toast}
        </div>
      )}
    </div>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between text-ink-soft">
      <span>{label}</span>
      <span className="font-semibold text-ink">{value}</span>
    </div>
  )
}
