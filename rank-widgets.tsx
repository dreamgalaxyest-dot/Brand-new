import { Swords } from 'lucide-react'
import { cn } from '@/lib/utils'
import { rankTiers, type MatchResult, type RankTier } from '@/lib/data'
import { EmptyState, ProgressBar } from '@/components/panel'
import { RankBadge } from '@/components/rank-badge'

export function RankProgress({ rating, tier, position }: { rating: number; tier: RankTier; position: number | null }) {
  const idx = rankTiers.findIndex((t) => t.tier === tier)
  const current = rankTiers[idx]
  const next = rankTiers[idx + 1]
  const toNext = next ? next.min - rating : 0

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-end justify-between">
        <div>
          <RankBadge tier={tier} />
          <p className="mt-3 font-display text-4xl font-bold tabular-nums">
            {rating.toLocaleString('en-US')}
            <span className="ml-1.5 text-base font-medium text-muted-foreground">pts</span>
          </p>
        </div>
        <div className="text-right text-sm">
          <p className="text-muted-foreground">Global SR</p>
          <p className="font-display text-lg font-semibold">{position ? `#${position}` : 'Unranked'}</p>
        </div>
      </div>
      {next ? (
        <div>
          <ProgressBar value={rating - current.min} max={next.min - current.min} />
          <p className="mt-2 text-xs text-muted-foreground">
            <span className="font-semibold text-foreground">{toNext.toLocaleString('en-US')} pts</span> to {next.tier}
          </p>
        </div>
      ) : null}
    </div>
  )
}

export function MatchHistory({ matches }: { matches: MatchResult[] }) {
  if (matches.length === 0) {
    return (
      <EmptyState
        icon={Swords}
        title="No matches yet"
        description="Verified bracket results will show up here once you have played."
      />
    )
  }
  return (
    <ul className="flex flex-col gap-2">
      {matches.map((m) => (
        <li key={m.id} className="flex items-center gap-3 rounded-lg bg-secondary/50 px-3 py-2.5 text-sm">
          <span
            className={cn(
              'flex size-7 items-center justify-center rounded-md font-display text-xs font-bold',
              m.result === 'W' ? 'bg-success/15 text-success' : 'bg-destructive/15 text-destructive',
            )}
          >
            <span className="sr-only">{m.result === 'W' ? 'Win' : 'Loss'}</span>
            <span aria-hidden="true">{m.result}</span>
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium">{m.opponent}</p>
            <p className="text-xs text-muted-foreground">
              {m.label} · {m.playedAt}
            </p>
          </div>
          <span className="font-display text-muted-foreground tabular-nums">{m.score}</span>
          {m.ratingChange !== undefined ? (
            <span
              className={cn(
                'w-10 text-right font-display font-semibold tabular-nums',
                m.ratingChange > 0 ? 'text-success' : 'text-destructive',
              )}
            >
              {m.ratingChange > 0 ? '+' : ''}
              {m.ratingChange}
            </span>
          ) : null}
        </li>
      ))}
    </ul>
  )
}
