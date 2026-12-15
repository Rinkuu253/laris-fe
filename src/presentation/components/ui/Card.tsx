import type { HTMLAttributes } from 'react'
import { cn } from '@/core/lib/cn'

const hasPaddingClass = (className?: string) => typeof className === 'string' && /(?:^|\s)(?:[a-z0-9_-]+:)*!?p[xytrbl]?-/.test(className)

/** Card luar: radius 14. Card di dalam card memakai InsetCard (radius 10, lebih tajam). */
export function Card({ className, ...rest }: HTMLAttributes<HTMLElement>) {
  return <section className={cn('rounded-card border border-line bg-card', !hasPaddingClass(className) && 'p-6', className)} {...rest} />
}

export function InsetCard({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('rounded-control bg-page', !hasPaddingClass(className) && 'p-4', className)} {...rest} />
}

export function CardTitle({ className, ...rest }: HTMLAttributes<HTMLHeadingElement>) {
  return <h2 className={cn('m-0 text-lg font-extrabold', className)} {...rest} />
}
