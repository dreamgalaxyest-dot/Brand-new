'use client'

import { useState, useTransition } from 'react'
import { Loader2 } from 'lucide-react'
import { createExtraOfferAction } from '@/app/actions/phase4'
import { Button } from '@/components/ui/button'
import {
  EXTRA_SHARE_OPTIONS_CENTS,
  PAYBACK_DAYS_DEFAULT,
  PAYBACK_DAYS_MAX,
  PAYBACK_DAYS_MIN,
  offerTerms,
} from '@/lib/extra-terms'
import { brPointsFor, formatDollars, type PlayerMode } from '@/lib/progression'

const fieldClass =
  'h-9 rounded-lg border border-input bg-secondary/60 px-2 text-sm focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none'

export function ExtraOfferForm({
  matchId,
  playerCount,
  mode,
  interestCap,
  tierLabel,
}: {
  matchId: string
  playerCount: number
  mode: PlayerMode
  interestCap: number
  tierLabel: string
}) {
  const [share, setShare] = useState<number>(EXTRA_SHARE_OPTIONS_CENTS[1])
  const [interest, setInterest] = useState(0)
  const [days, setDays] = useState(PAYBACK_DAYS_DEFAULT)
  const [error, setError] = useState<string>()
  const [sent, setSent] = useState(false)
  const [pending, startTransition] = useTransition()

  const canCharge = mode === 'competitor' && interestCap > 0
  const terms = offerTerms(playerCount, share, canCharge ? interest : 0)
  const points = brPointsFor(terms.totalCents, mode)

  if (sent) {
    return (
      <div role="status" className="rounded-xl border border-success/30 bg-success/10 p-4 text-sm">
        <p className="font-medium text-success">Offer sent to {playerCount} {playerCount === 1 ? 'player' : 'players'}.</p>
        <p className="mt-1 text-muted-foreground">It takes effect once every player accepts, and expires in 24 hours.</p>
        <Button size="sm" variant="outline" className="mt-3" onClick={() => setSent(false)}>
          Make another offer
        </Button>
      </div>
    )
  }

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault()
        startTransition(async () => {
          setError(undefined)
          const result = await createExtraOfferAction(matchId, {
            shareCents: share,
            interestPct: terms.interestPct,
            paybackDays: terms.interestPct > 0 ? days : 0,
          })
          if (result.error) setError(result.error)
          else setSent(true)
        })
      }}
    >
      <div className="flex flex-wrap gap-4">
        <label className="flex flex-col gap-1.5 text-sm">
          <span className="text-muted-foreground">Amount per player</span>
          <select value={share} onChange={(e) => setShare(Number(e.target.value))} className={fieldClass}>
            {EXTRA_SHARE_OPTIONS_CENTS.map((cents) => (
              <option key={cents} value={cents}>
                {formatDollars(cents)}
              </option>
            ))}
          </select>
        </label>

        {canCharge ? (
          <>
            <label className="flex flex-col gap-1.5 text-sm">
              <span className="text-muted-foreground">Interest</span>
              <select value={interest} onChange={(e) => setInterest(Number(e.target.value))} className={fieldClass}>
                <option value={0}>None (gift)</option>
                {Array.from({ length: interestCap }, (_, i) => i + 1).map((pct) => (
                  <option key={pct} value={pct}>
                    {pct}%
                  </option>
                ))}
              </select>
            </label>
            {interest > 0 ? (
              <label className="flex flex-col gap-1.5 text-sm">
                <span className="text-muted-foreground">Payback within (days)</span>
                <input
                  type="number"
                  inputMode="numeric"
                  min={PAYBACK_DAYS_MIN}
                  max={PAYBACK_DAYS_MAX}
                  value={days}
                  onChange={(e) => setDays(Math.min(PAYBACK_DAYS_MAX, Math.max(PAYBACK_DAYS_MIN, Number(e.target.value) || PAYBACK_DAYS_MIN)))}
                  className={`${fieldClass} w-28`}
                />
              </label>
            ) : null}
          </>
        ) : null}
      </div>

      <p className="text-xs text-muted-foreground">
        {mode === 'fan'
          ? 'Fan backing is a gift with no interest. You earn 2x Backing Rank points.'
          : interestCap > 0
            ? `${tierLabel} backers can charge up to ${interestCap}% interest.`
            : 'Interest terms unlock at Gold tier. Until then your extra backing is a gift.'}
      </p>

      <dl className="grid gap-x-6 gap-y-1 rounded-xl border border-border bg-secondary/30 p-4 text-sm sm:grid-cols-2">
        <div className="flex justify-between gap-3">
          <dt className="text-muted-foreground">Players</dt>
          <dd className="tabular-nums">{playerCount}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-muted-foreground">You pay in total</dt>
          <dd className="font-medium tabular-nums">{formatDollars(terms.totalCents)}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-muted-foreground">Each player repays</dt>
          <dd className="tabular-nums">{terms.interestPct > 0 ? formatDollars(terms.repayCents) : 'Nothing'}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-muted-foreground">You earn</dt>
          <dd className="tabular-nums">{points} BR</dd>
        </div>
      </dl>

      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      <Button type="submit" disabled={pending} className="self-start">
        {pending ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
        Send offer to all players
      </Button>
    </form>
  )
}
