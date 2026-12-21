import Link from 'next/link'
import { Users } from 'lucide-react'
import { getCategory, platformLabel } from '@/lib/game-catalog'
import type { Squad } from '@/lib/squads'

export function PlatformBadge({ platform }: { platform: string }) {
  return (
    <span className="rounded-md bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">{platformLabel(platform)}</span>
  )
}

export function SquadCard({ squad, pending = 0 }: { squad: Squad; pending?: number }) {
  const platforms = [...new Set(squad.members.map((m) => m.platform))]
  return (
    <Link
      href={`/squads/${squad.id}`}
      className="flex flex-col gap-3 rounded-xl border border-border bg-secondary/30 p-4 transition-colors hover:border-primary/50 hover:bg-secondary/60 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-semibold text-balance">{squad.name}</h3>
          <p className="mt-1 text-sm text-muted-foreground">{getCategory(squad.category ?? '')?.label ?? 'All categories'}</p>
        </div>
        <span
          className={
            squad.open
              ? 'rounded-full border border-success/30 bg-success/15 px-2 py-0.5 text-[11px] font-semibold tracking-wider text-success uppercase'
              : 'rounded-full border border-border bg-muted px-2 py-0.5 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase'
          }
        >
          {squad.open ? 'Open' : 'Closed'}
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {platforms.map((p) => (
          <PlatformBadge key={p} platform={p} />
        ))}
      </div>
      <div className="flex items-center justify-between text-sm text-muted-foreground">
        <span className="flex items-center gap-1.5 tabular-nums">
          <Users className="size-4" aria-hidden="true" />
          {squad.members.length} / {squad.maxSize} players
        </span>
        {pending > 0 ? (
          <span className="font-medium text-accent">
            {pending} {pending === 1 ? 'request' : 'requests'} pending
          </span>
        ) : null}
      </div>
    </Link>
  )
}
