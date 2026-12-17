import { useCallback, useEffect, useState } from 'react'
import { Badge, Button, Card, InsetCard } from '../../components/ui'
import { ErrorBox } from '../auth/LoginPage'
import { ConfirmDialog, PageHeader } from './shared'
import { useSessionStore } from '../../stores/session-store'
import { container } from '@/di/container'
import type { Device } from '@/domain/entities/device'
import { MAX_ACTIVE_DEVICES } from '@/domain/entities/employee-session'
import { errorMessage } from '@/core/lib/result'
import { useLocale, useT, useTErr } from '../../i18n/useT'

/** Lewat 15 menit tanpa sinkron = perlu dicek (sama dengan dashboard). */
const STALE_MS = 15 * 60_000

/** Perangkat terdaftar = sesi akun kafe. Maksimal 5 aktif per akun; cabut untuk memberi slot ke perangkat baru. */
export function DevicesPage() {
  const t = useT()
  const te = useTErr()
  const locale = useLocale()
  const current = useSessionStore((s) => s.device)
  const [list, setList] = useState<Device[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [revoke, setRevoke] = useState<Device | null>(null)
  const [loadedAt, setLoadedAt] = useState(0)

  const load = useCallback(() => {
    container()
      .devices.list()
      .then((l) => {
        setList(l)
        setLoadedAt(Date.now())
      }).catch((e) => setError(errorMessage(e)))
  }, [])
  useEffect(load, [load])

  const fmt = (iso: string) => new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso))

  return (
    <div className="mx-auto flex max-w-[1160px] flex-col gap-3 md:h-[calc(100dvh-56px-28px)] md:overflow-hidden lg:h-[calc(100dvh-64px-48px)] lg:gap-4">
      <PageHeader
        title={t('dev.title')}
        sub={t('dev.sub')}
        action={list ? <Badge tone={list.length >= MAX_ACTIVE_DEVICES ? 'core' : 'neutral'}>{t('dev.count', { n: list.length, max: MAX_ACTIVE_DEVICES })}</Badge> : undefined}
      />
      {error && <ErrorBox text={te(error)!} />}
      <Card className="scroll-touch min-h-0 flex-1 overflow-auto p-0">
        <table className="w-full min-w-[580px] border-collapse text-xs md:text-[13px] lg:text-sm">
          <thead className="sticky top-0 z-10 bg-page">
            <tr className="border-b border-line text-left text-xs text-ink-muted">
              <th className="px-4 py-3 font-bold">{t('common.name')}</th>
              <th className="px-3.5 py-3 font-bold">{t('dev.col.code')}</th>
              <th className="px-3.5 py-3 font-bold">{t('dev.col.lastSync')}</th>
              <th className="px-4 py-3 text-right font-bold">{t('common.actions')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line-soft">
            {(list ?? []).map((d) => {
              const isThis = current?.id === d.id
              const stale = !d.lastSyncAt || loadedAt - new Date(d.lastSyncAt).getTime() > STALE_MS
              return (
                <tr key={d.id}>
                  <td className="px-4 py-3">
                    <span className="font-bold">{d.name}</span> {isThis && <Badge tone="brand">{t('dev.thisDevice')}</Badge>}
                  </td>
                  <td className="px-3.5 py-3 font-mono text-ink-soft">{d.code}</td>
                  <td className="px-3.5 py-3">
                    {d.lastSyncAt ? <span className={stale ? 'text-warning' : 'text-ink-soft'}>{fmt(d.lastSyncAt)}</span> : <span className="text-ink-muted">{t('dev.never')}</span>}
                  </td>
                  <td className="px-4 py-2 text-right">
                    <Button variant="danger" size="sm" disabled={isThis} title={isThis ? t('dev.thisDeviceHint') : undefined} onClick={() => setRevoke(d)}>
                      {t('dev.revoke')}
                    </Button>
                  </td>
                </tr>
              )
            })}
            {list?.length === 0 && (
              <tr>
                <td colSpan={4} className="px-4 py-8 text-center text-sm text-ink-muted">
                  {t('dev.empty')}
                </td>
              </tr>
            )}
            {list === null && !error && (
              <tr>
                <td colSpan={4} className="px-4 py-8 text-center text-sm text-ink-muted">
                  {t('common.loading')}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </Card>
      <InsetCard className="flex-none text-xs leading-normal text-ink-soft lg:text-sm">{t('dev.note')}</InsetCard>
      <ConfirmDialog
        open={!!revoke}
        title={t('dev.revokeTitle', { name: revoke?.name ?? '' })}
        description={t('dev.revokeDesc')}
        confirmLabel={t('dev.revoke')}
        onClose={() => setRevoke(null)}
        onConfirm={() =>
          revoke &&
          container()
            .devices.revoke(revoke.id)
            .then(load)
            .catch((e) => setError(errorMessage(e)))
        }
      />
    </div>
  )
}
