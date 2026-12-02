import { useNavigate } from 'react-router-dom'
import { LogoMark } from '../../components/brand/Logo'
import { Button, Icon, Pill } from '../../components/ui'
import { SyncBadge } from '../../components/layout/SyncBadge'
import { useCashierStore } from '../../stores/cashier-store'
import { useSessionStore } from '../../stores/session-store'
import { usePrinterStore } from '../../stores/printer-store'
import { clock } from '@/core/lib/date'

export function PosHeader() {
  const navigate = useNavigate()
  const tenant = useSessionStore((s) => s.auth?.tenant.name)
  const mode = useSessionStore((s) => s.mode)
  const { cashier, shiftOpenedAt, lock } = useCashierStore()
  const printer = usePrinterStore()
  return (
    <header className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-line bg-card px-4 py-2.5 pt-[max(10px,env(safe-area-inset-top))] md:px-5">
      <div className="flex items-center gap-3">
        <LogoMark size={28} />
        <div className="flex flex-col">
          <span className="text-[15px] font-extrabold">{tenant}</span>
          <span className="text-[13px] text-ink-muted">
            {cashier?.name}
            {shiftOpenedAt ? ` · shift sejak ${clock(new Date(shiftOpenedAt))}` : ''}
          </span>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {mode === 'demo' && <Pill tone="core">{useSessionStore.getState().auth?.tenant.id === 'demo-tenant' ? 'Mode demo' : 'Data lokal'}</Pill>}
        <SyncBadge />
        <Pill tone={printer.kind === 'browser' || printer.connectedName ? 'neutral' : 'warning'}>
          <Icon name="printer" size={16} />
          {printer.kind === 'browser' ? 'Cetak lewat browser' : printer.connectedName ? `${printer.connectedName} siap` : printer.kind === 'windows' ? 'Printer Windows belum dipilih' : 'Printer belum tersambung'}
        </Pill>
        {cashier && cashier.role !== 'kasir' && (
          <Button variant="secondary" size="sm" onClick={() => navigate('/admin')}>
            <Icon name="settings" size={16} /> Dashboard dan pengaturan
          </Button>
        )}
        <Button
          variant="secondary"
          size="sm"
          onClick={() => {
            lock()
            navigate('/pin')
          }}
        >
          <Icon name="lock" size={16} /> Kunci
        </Button>
      </div>
    </header>
  )
}
