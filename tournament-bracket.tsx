import type { ReactNode } from 'react'
import Link from 'next/link'
import { Crown, Radio, ShieldAlert, ShieldCheck, TriangleAlert } from 'lucide-react'
import { cn } from '@/lib/utils'
import { roundName, type BracketMatch } from '@/lib/data'
import { StatusPill } from '@/components/panel'

function Slot({
  player,
  winner,
  highlight,
}: {
  player: BracketMatch['playerA']
  winner: boolean
  highlight: boolean
}) {
  if (!player) {
    return (
      <div className="flex h-10 items-center px-3 text-sm text-muted-foreground/60 italic">TBD</div>
    )
  }
  return (
    <div
      className={cn(
        'flex h-10 items-center gap-2 px-3 text-sm',
        winner ? 'font-semibold text-foreground' : 'text-muted-foreground',
        highlight && 'bg-primary/10',
      )}
    >
      <span className="w-4 text-xs text-muted-foreground tabular-nums">{player.seed}</span>
      <span className="flex-1 truncate">{player.tag}</span>
      {winner ? <Crown className="size-3.5 text-gold" aria-label="Winner" /> : null}
      <span
        className={cn(
          'w-5 text-right font-display tabular-nums',
          winner ? 'text-accent' : 'text-muted-foreground',
        )}
      >
        {player.score ?? '–'}
      </span>
    </div>
  )
}

const verificationBadge = {
  verified: { label: 'Verified', icon: ShieldCheck, className: 'text-success' },
  unverified: { label: 'Self-reported', icon: ShieldAlert, className: 'text-muted-foreground' },
  disputed: { label: 'Disputed', icon: TriangleAlert, className: 'text-destructive' },
} as const

function VerificationBadge({ status }: { status: BracketMatch['verificationStatus'] }) {
  if (status !== 'verified' && status !== 'unverified' && status !== 'disputed') return null
  const { label, icon: Icon, className } = verificationBadge[status]
  return (
    <span className={cn('flex items-center gap-1 text-[11px] font-medium', className)}>
      <Icon className="size-3" aria-hidden="true" />
      {label}
    </span>
  )
}

function MatchCard({
  match,
  focusTag,
  action,
}: {
  match: BracketMatch
  focusTag?: string
  action?: ReactNode
}) {
  const { playerA, playerB, status } = match
  const done = status === 'complete'
  // The stored winner is authoritative; scores are only a fallback for static data.
  const aWins = done && (match.winnerSlot ? match.winnerSlot === 'A' : (playerA?.score ?? 0) > (playerB?.score ?? 0))
  const bWins = done && (match.winnerSlot ? match.winnerSlot === 'B' : (playerB?.score ?? 0) > (playerA?.score ?? 0))

  return (
    <div
      className={cn(
        'w-56 overflow-hidden rounded-xl border bg-secondary/60',
        status === 'live' ? 'border-destructive/50 shadow-[0_0_24px_-8px] shadow-destructive/60' : 'border-border',
      )}
    >
      <div className="flex items-center justify-between border-b border-border px-3 py-1.5">
        <span className="text-[11px] font-medium tracking-wider text-muted-foreground uppercase">
          {match.label ?? match.id.toUpperCase()}
        </span>
        {status === 'upcoming' && match.startsAt ? (
          <span className="text-[11px] text-muted-foreground">{match.startsAt}</span>
        ) : (
          <StatusPill status={status} />
        )}
      </div>
      <Slot player={playerA} winner={aWins} highlight={playerA?.tag === focusTag} />
      <div className="h-px bg-border" />
      <Slot player={playerB} winner={bWins} highlight={playerB?.tag === focusTag} />
      {match.verificationStatus && match.verificationStatus !== 'none' && match.verificationStatus !== 'pending' ? (
        <div className="flex items-center border-t border-border px-3 py-1.5">
          <VerificationBadge status={match.verificationStatus} />
        </div>
      ) : null}
      {status === 'live' ? (
        <Link
          href={`/live/${match.id}`}
          className="flex items-center justify-center gap-1.5 border-t border-border py-1.5 text-xs font-semibold text-destructive transition-colors hover:bg-destructive/10 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          <Radio className="size-3.5" aria-hidden="true" />
          Watch or go live
        </Link>
      ) : null}
      {action}
    </div>
  )
}

export function TournamentBracket({
  matches,
  focusTag,
  renderAction,
}: {
  matches: BracketMatch[]
  focusTag?: string
  renderAction?: (match: BracketMatch) => ReactNode
}) {
  const rounds = [...new Set(matches.map((m) => m.round))].sort((a, b) => a - b)

  return (
    <div className="-mx-1 overflow-x-auto px-1 pb-2">
      <div className="flex min-w-max gap-10">
        {rounds.map((round) => (
          <div key={round} className="flex flex-col">
            <h3 className="mb-4 font-display text-xs font-semibold tracking-[0.2em] text-muted-foreground uppercase">
              {roundName(round, rounds.length)}
            </h3>
            <ol className="flex flex-1 flex-col justify-around gap-4">
              {matches
                .filter((m) => m.round === round)
                .map((match) => (
                  <li key={match.id} className="relative flex items-center">
                    <MatchCard match={match} focusTag={focusTag} action={renderAction?.(match)} />
                    {round !== rounds[rounds.length - 1] ? (
                      <span className="absolute top-1/2 -right-10 h-px w-10 bg-border" aria-hidden="true" />
                    ) : null}
                  </li>
                ))}
            </ol>
          </div>
        ))}
      </div>
    </div>
  )
}
