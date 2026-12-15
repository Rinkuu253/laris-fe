import type { ReceiptLine } from '@/domain/services/printer'
import { COLS_58, pairLine } from '@/domain/usecases/build-receipt'
import { cn } from '@/core/lib/cn'

/** Pratinjau struk 58mm: meniru 32 karakter per baris. Juga area cetak lewat browser. */
export function ReceiptPreview({ lines, className, label = 'Pratinjau struk 58mm' }: { lines: ReceiptLine[]; className?: string; label?: string }) {
  return (
    <figure className={cn('m-0 flex flex-col items-center gap-2.5', className)} aria-label={label}>
      <figcaption className="text-xs font-bold tracking-[0.06em] text-ink-muted uppercase">{label}</figcaption>
      <div className="print-area w-[260px] bg-white px-3 pt-4 pb-6 font-mono text-[11.5px] leading-[1.45] text-[#111] shadow-[0_1px_3px_rgba(0,0,0,0.12),0_8px_24px_rgba(0,0,0,0.06)]">
        {lines.map((l, i) => {
          if (l.kind === 'divider') return <div key={i} className="my-2 border-t border-dashed border-[#111]" />
          if (l.kind === 'feed') return null
          if (l.kind === 'pair')
            return (
              <pre key={i} className={cn('m-0 font-mono whitespace-pre', l.bold && 'font-extrabold', l.tall && 'py-0.5 text-[12.5px] leading-tight')}>
                {pairLine(l.left, l.right, COLS_58)}
              </pre>
            )
          return (
            <pre
              key={i}
              className={cn(
                'm-0 font-mono whitespace-pre-wrap',
                l.align === 'center' && 'text-center',
                l.align === 'right' && 'text-right',
                l.bold && 'font-bold',
                l.big && 'text-[14px] font-extrabold',
                l.tall && 'py-0.5 text-[13px] leading-tight font-extrabold',
              )}
            >
              {l.text || ' '}
            </pre>
          )
        })}
      </div>
    </figure>
  )
}
