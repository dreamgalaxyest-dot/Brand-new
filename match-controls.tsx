'use client'

import { useState, useTransition } from 'react'
import Link from 'next/link'
import { Loader2 } from 'lucide-react'
import { backMatchAction, setMatchStatusAction } from '@/app/actions/phase1'
import { Button, buttonVariants } from '@/components/ui/button'
import { brPointsFor, formatDollars, MAX_BACKING, type PlayerMode } from '@/lib/progression'
import { cn } from '@/lib/utils'

const selectClass =
  'h-9 rounded-lg border border-input bg-secondary/60 px-2 text-sm focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none'

export function BackControl({
  matchId,
  minCents,
  signedIn,
  alreadyBacked,
  isHost,
  mode = 'competitor',
  remainingCents = null,
}: {
  matchId: string
  minCents: number
  signedIn: boolean
  alreadyBacked: boolean
  isHost: boolean
  mode?: PlayerMode
  /** Competitor dollars left under today's cap; null means uncapped (Fan mode or signed out). */
  remainingCents?: number | null
}) {
  const [amount, setAmount] = useState(minCents)
  const [error, setError] = useState<string>()
  const [done, setDone] = useState(alreadyBacked)
  const [pending, startTransition] = useTransition()

  if (!signedIn) {
    return (
      <Link href="/sign-in?next=/crowdfund" className={cn(buttonVariants({ size: 'sm' }), 'px-4')}>
        Sign in to back
      </Link>
    )
  }
  if (isHost) return <span className="text-xs text-muted-foreground">You are hosting this match</span>
  if (done) return <span className="text-sm font-medium text-success">You are backing this match</span>

  const options: number[] = []
  for (let cents = minCents; cents <= MAX_BACKING * 100; cents += 50) {
    if (remainingCents === null || cents <= remainingCents) options.push(cents)
  }
  if (options.length === 0) {
    return <span className="text-xs text-muted-foreground">Daily $25.00 cap reached</span>
  }
  const selected = options.includes(amount) ? amount : options[0]
  const points = brPointsFor(selected, mode)

  return (
    <div className="flex flex-col items-end gap-1.5">
      <div className="flex items-center gap-2">
        <select
          aria-label="Backing amount"
          value={selected}
          onChange={(e) => setAmount(Number(e.target.value))}
          className={selectClass}
        >
          {options.map((cents) => (
            <option key={cents} value={cents}>
              {formatDollars(cents)}
            </option>
          ))}
        </select>
        <Button
          size="sm"
          className="px-4"
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              setError(undefined)
              const result = await backMatchAction(matchId, selected / 100)
              if (result.error) setError(result.error)
              else setDone(true)
            })
          }
        >
          {pending ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
          Back match
        </Button>
      </div>
      <p className="text-xs text-muted-foreground tabular-nums">
        Earns +{Number.isInteger(points) ? points : points.toFixed(1)} BR · {mode === 'fan' ? 'Fan 2x' : 'Competitor 1x'}
      </p>
      {error ? (
        <p role="alert" className="max-w-xs text-right text-xs text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  )
}

export function HostControls({ matchId, status, funded }: { matchId: string; status: string; funded: boolean }) {
  const [error, setError] = useState<string>()
  const [pending, startTransition] = useTransition()

  const change = (next: string) =>
    startTransition(async () => {
      setError(undefined)
      const result = await setMatchStatusAction(matchId, next)
      if (result.error) setError(result.error)
    })

  return (
    <div className="flex flex-col items-end gap-1.5">
      <div className="flex gap-2">
        {status === 'funded' ? (
          <Button size="sm" disabled={pending} onClick={() => change('live')}>
            Go live
          </Button>
        ) : null}
        {status === 'crowdfunding' && !funded ? (
          <Button size="sm" variant="outline" disabled>
            Needs 100 backers
          </Button>
        ) : null}
        {status === 'live' ? (
          <Button size="sm" variant="outline" disabled={pending} onClick={() => change('complete')}>
            Mark complete
          </Button>
        ) : null}
      </div>
      {error ? (
        <p role="alert" className="max-w-xs text-right text-xs text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  )
}
