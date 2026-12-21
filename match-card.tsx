import Link from 'next/link'
import { BackControl, HostControls } from '@/components/match-controls'
import { ProgressBar } from '@/components/panel'
import { RankBadge } from '@/components/rank-badge'
import { BACKER_GATE, MATCH_FORMATS, formatDollars, type PlayerMode } from '@/lib/progression'
import type { ScheduledMatch, ScheduledStatus } from '@/lib/scheduled-matches'
import { cn } from '@/lib/utils'

const statusLabel: Record<ScheduledStatus, string> = {
  crowdfunding: 'Crowdfunding',
  funded: 'Ready to start',
  live: 'Live',
  stopped: 'Stopped',
  complete: 'Completed',
  cancelled: 'Cancelled',
}

const statusStyle: Record<ScheduledStatus, string> = {
  crowdfunding: 'border-border bg-muted text-muted-foreground',
  funded: 'border-success/30 bg-success/15 text-success',
  live: 'border-destructive/30 bg-destructive/15 text-destructive',
  stopped: 'border-destructive/30 bg-destructive/10 text-destructive',
  complete: 'border-border bg-muted text-muted-foreground',
  cancelled: 'border-destructive/30 bg-destructive/10 text-destructive',
}

const formatStart = (iso: string) =>
  new Date(iso).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'UTC',
    timeZoneName: 'short',
  })

export function MatchCard({
  match,
  viewerId,
  backed,
  compact = false,
  mode = 'competitor',
  remainingCents = null,
  linked = true,
}: {
  match: ScheduledMatch
  viewerId: string | null
  backed: boolean
  compact?: boolean
  mode?: PlayerMode
  remainingCents?: number | null
  /** Link the title to the match page; off on the match page itself. */
  linked?: boolean
}) {
  const format = MATCH_FORMATS.find((f) => f.id === match.format)?.label ?? match.format
  const isHost = viewerId === match.hostId
  const remaining = Math.max(0, BACKER_GATE - match.backerCount)

  return (
    <article className="flex flex-col gap-4 rounded-xl border border-border bg-secondary/30 p-4">
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-semibold text-balance">
            {linked ? (
              <Link href={`/crowdfund/${match.id}`} className="underline-offset-2 hover:underline">
                {match.title}
              </Link>
            ) : (
              match.title
            )}
          </h3>
          <p className="mt-1 text-sm text-muted-foreground">
            {match.game} · {format}
          </p>
        </div>
        <span
          className={cn(
            'shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-semibold tracking-wider uppercase',
            statusStyle[match.status],
          )}
        >
          {statusLabel[match.status]}
        </span>
      </header>

      <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
        <span className="text-foreground">{match.hostName}</span>
        <RankBadge tier={match.hostTier} />
        <span aria-hidden="true">·</span>
        <time dateTime={match.startsAt}>{formatStart(match.startsAt)}</time>
      </div>

      <div>
        <div className="mb-2 flex items-baseline justify-between text-sm">
          <span className="font-medium tabular-nums">
            {match.backerCount} / {BACKER_GATE} Backers
          </span>
          <span className="text-muted-foreground tabular-nums">
            {match.status === 'crowdfunding' ? `${remaining} to go` : formatDollars(match.raisedCents)}
          </span>
        </div>
        <ProgressBar value={match.backerCount} max={BACKER_GATE} />
      </div>

      {!compact ? (
        <footer className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs text-muted-foreground">
            Backing: {formatDollars(match.minBackingCents)} – $5.00
          </span>
          {match.status === 'crowdfunding' ? (
            <BackControl
              matchId={match.id}
              minCents={match.minBackingCents}
              signedIn={viewerId !== null}
              alreadyBacked={backed}
              isHost={isHost}
              mode={mode}
              remainingCents={remainingCents}
            />
          ) : null}
          {isHost && match.status !== 'complete' ? (
            <HostControls matchId={match.id} status={match.status} funded={match.backerCount >= BACKER_GATE} />
          ) : null}
        </footer>
      ) : null}
    </article>
  )
}
