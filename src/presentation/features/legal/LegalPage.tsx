import { useNavigate } from 'react-router-dom'
import { Badge, Card, Icon, Segmented } from '../../components/ui'
import { Logo } from '../../components/brand/Logo'
import { privacy, terms, termsEffective } from './content'

/** Syarat dan Ketentuan serta Kebijakan Privasi (publik, tanpa login). */
export function LegalPage({ tab }: { tab: 'syarat' | 'privasi' }) {
  const navigate = useNavigate()
  const sections = tab === 'syarat' ? terms : privacy
  return (
    <div className="min-h-dvh bg-page px-4 py-8">
      <div className="mx-auto flex max-w-[760px] flex-col gap-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button type="button" onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/'))} className="inline-flex cursor-pointer items-center gap-1 border-0 bg-transparent p-0 text-sm font-bold text-brand">
            <Icon name="back" size={16} /> Kembali
          </button>
          <Badge tone="warning">DRAF · perlu ditinjau ahli hukum</Badge>
        </div>
        <Logo size={28} />
        <Segmented
          label="Dokumen"
          value={tab}
          options={[
            { value: 'syarat', label: 'Syarat dan Ketentuan' },
            { value: 'privasi', label: 'Kebijakan Privasi' },
          ]}
          onChange={(v) => navigate(`/legal/${v}`, { replace: true })}
        />
        <Card className="flex flex-col gap-5 p-7 md:p-9">
          <div className="flex flex-col gap-1">
            <h1 className="m-0 text-[28px] font-extrabold tracking-tight">{tab === 'syarat' ? 'Syarat dan Ketentuan' : 'Kebijakan Privasi'}</h1>
            <span className="text-sm text-ink-muted">
              Berlaku sejak {termsEffective}
              {tab === 'privasi' && ' · disusun mengacu UU No. 27 Tahun 2022 tentang Pelindungan Data Pribadi'}
            </span>
          </div>
          {sections.map((s) => (
            <section key={s.title} className="flex flex-col gap-1.5">
              <h2 className="m-0 text-lg font-bold">{s.title}</h2>
              <p className="m-0 text-[15px] leading-relaxed text-ink-soft">{s.body}</p>
            </section>
          ))}
        </Card>
      </div>
    </div>
  )
}
