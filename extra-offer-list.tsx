'use client'

import { useState, useTransition } from 'react'
import { Loader2 } from 'lucide-react'
import { respondToOfferAction, withdrawOfferAction } from '@/app/actions/phase4'
import { RankBadge } from '@/components/rank-badge'
import { EmptyState } from '@/components/panel'
import { Button } from '@/components/ui/button'
import type { ExtraOffer } from '@/lib/extra-backing'
import { formatDueDate } from '@/lib/extra-terms'
import { formatDollars } from '@/lib/progression'
import { cn } from '@/lib/utils'

const statusStyle: Record<ExtraOffer['status'], string> = {
  pending: 'border-border bg-muted text-muted-foreground',
  accepted: 'border-success/30 bg-success/15 text-success',
  declined: 'border-destructive/30 bg-destructive/15 text-destructive',
  withdrawn: 'border-border bg-muted text-muted-foreground',
  expired: 'border-border bg-muted text-muted-foreground',
}

export function OfferTermsSummary({ offer }: { offer: ExtraOffer }) {
  const loan = offer.interestPct > 0
  return (
    <p className="text-sm text-muted-foreground">
      {formatDollars(offer.shareCents)} to each of {offer.players.length} {offer.players.length === 1 ? 'player' : 'players'} (
      {formatDollars(offer.totalCents)} total).{' '}
      {loan
        ? `Each repays ${formatDollars(offer.repayCents)} (${offer.interestPct}% interest) within ${offer.paybackDays} days of accepting.`
        : 'A gift: nothing to repay and no interest.'}
    </p>
  )
}

export function OfferCard({
  offer,
  viewerId,
  showMatch = false,
}: {
  offer: ExtraOffer
  viewerId: string | null
  showMatch?: boolean
}) {
  const [error, setError] = useState<string>()
  const [pending, startTransition] = useTransition()
  const isPlayer = viewerId !== null && offer.players.some((p) => p.id === viewerId)
  const isBacker = viewerId === offer.backerId
  const answered = viewerId !== null && offer.acceptedIds.includes(viewerId)
  const open = offer.status === 'pending'

  const run = (task: () => Promise<{ error?: string }>) =>
    startTransition(async () => {
      setError(undefined)
      const result = await task()
      if (result.error) setError(result.error)
    })

  return (
    <li className="flex flex-col gap-3 rounded-xl border border-border bg-secondary/30 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium">{isBacker ? 'You' : offer.backerName}</span>
          <RankBadge tier={offer.backerTier} />
          {showMatch ? <span className="text-sm text-muted-foreground">on {offer.matchTitle}</span> : null}
        </div>
        <span
          className={cn(
            'rounded-full border px-2 py-0.5 text-[11px] font-semibold tracking-wider uppercase',
            statusStyle[offer.status],
          )}
        >
          {offer.status}
        </span>
      </div>

      <OfferTermsSummary offer={offer} />

      {open ? (
        <p className="text-xs text-muted-foreground tabular-nums">
          {offer.acceptedIds.length} of {offer.players.length} players accepted · expires {formatDueDate(offer.expiresAt)}
        </p>
      ) : null}

      {open && isPlayer && !answered ? (
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" disabled={pending} onClick={() => run(() => respondToOfferAction(offer.id, offer.matchId, true))}>
            {pending ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
            Accept
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={pending}
            onClick={() => run(() => respondToOfferAction(offer.id, offer.matchId, false))}
          >
            Decline
          </Button>
          <span className="text-xs text-muted-foreground">One decline voids the offer for everyone.</span>
        </div>
      ) : null}
      {open && isPlayer && answered ? <p className="text-sm text-success">You accepted. Waiting on the other players.</p> : null}
      {open && isBacker ? (
        <div>
          <Button size="sm" variant="outline" disabled={pending} onClick={() => run(() => withdrawOfferAction(offer.id, offer.matchId))}>
            Withdraw offer
          </Button>
        </div>
      ) : null}
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </li>
  )
}

export function OfferList({ offers, viewerId, showMatch = false }: { offers: ExtraOffer[]; viewerId: string | null; showMatch?: boolean }) {
  if (!offers.length) {
    return <EmptyState title="No extra backing offers yet" description="Offers made while the match is live appear here for every player to accept." />
  }
  return (
    <ul className="flex flex-col gap-3">
      {offers.map((offer) => (
        <OfferCard key={offer.id} offer={offer} viewerId={viewerId} showMatch={showMatch} />
      ))}
    </ul>
  )
}
