import Link from 'next/link'
import { ArrowRight, type LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

export function Panel({
  id,
  title,
  description,
  href,
  hrefLabel = 'View all',
  action,
  className,
  children,
}: {
  id?: string
  title?: string
  description?: string
  href?: string
  hrefLabel?: string
  action?: React.ReactNode
  className?: string
  children: React.ReactNode
}) {
  return (
    <section id={id} className={cn('scroll-mt-24 rounded-2xl border border-border bg-card p-5 md:p-6', className)}>
      {title ? (
        <div className="mb-5 flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold tracking-wide">{title}</h2>
            {description ? <p className="mt-1 text-sm text-muted-foreground">{description}</p> : null}
          </div>
          {action}
          {href ? (
            <Link
              href={href}
              className="flex shrink-0 items-center gap-1 text-sm font-medium text-accent hover:underline"
            >
              {hrefLabel}
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </Link>
          ) : null}
        </div>
      ) : null}
      {children}
    </section>
  )
}

export function PageHeader({ eyebrow, title, description }: { eyebrow: string; title: string; description: string }) {
  return (
    <div className="mb-8">
      <p className="font-display text-xs font-semibold tracking-[0.25em] text-accent uppercase">{eyebrow}</p>
      <h1 className="mt-2 text-3xl font-bold text-balance md:text-4xl">{title}</h1>
      <p className="mt-2 max-w-2xl text-pretty text-muted-foreground">{description}</p>
    </div>
  )
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  children,
  className,
}: {
  icon?: LucideIcon
  title: string
  description?: string
  children?: React.ReactNode
  className?: string
}) {
  return (
    <div
      className={cn(
        'flex flex-col items-center gap-3 rounded-xl border border-dashed border-border bg-secondary/30 px-6 py-10 text-center',
        className,
      )}
    >
      {Icon ? (
        <span className="flex size-10 items-center justify-center rounded-full bg-muted text-muted-foreground">
          <Icon className="size-5" aria-hidden="true" />
        </span>
      ) : null}
      <h3 className="font-display text-base font-semibold text-balance">{title}</h3>
      {description ? <p className="max-w-md text-sm text-pretty text-muted-foreground">{description}</p> : null}
      {children}
    </div>
  )
}

export function ProgressBar({ value, max, className }: { value: number; max: number; className?: string }) {
  const pct = Math.min(100, Math.round((value / max) * 100))
  return (
    <div
      role="progressbar"
      aria-valuenow={pct}
      aria-valuemin={0}
      aria-valuemax={100}
      className={cn('h-2 w-full overflow-hidden rounded-full bg-muted', className)}
    >
      <div className="h-full rounded-full bg-gradient-to-r from-primary to-accent" style={{ width: `${pct}%` }} />
    </div>
  )
}

export function StatusPill({ status }: { status: 'live' | 'registering' | 'upcoming' | 'complete' }) {
  const styles = {
    live: 'bg-destructive/15 text-destructive border-destructive/30',
    registering: 'bg-success/15 text-success border-success/30',
    upcoming: 'bg-muted text-muted-foreground border-border',
    complete: 'bg-muted text-muted-foreground border-border',
  }
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-semibold tracking-wider uppercase',
        styles[status],
      )}
    >
      {status === 'live' ? <span className="size-1.5 animate-pulse rounded-full bg-current" aria-hidden="true" /> : null}
      {status}
    </span>
  )
}
