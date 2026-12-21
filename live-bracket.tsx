'use client'

import { useState, type FormEvent } from 'react'
import useSWR from 'swr'
import { Loader2, ShieldAlert, ShieldCheck, TriangleAlert, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { TournamentBracket } from '@/components/tournament-bracket'
import { useSession } from '@/lib/auth-client'
import { cn } from '@/lib/utils'
import type { BracketMatch } from '@/lib/data'

const POLL_INTERVAL_MS = 5000

type ConcludeReport = {
  status: 'verified' | 'unverified' | 'disputed'
  reason: string
  reportedWinner: 'A' | 'B'
  ratingChange: Partial<Record<'A' | 'B', number>>
  advancedTo: string | null
}

type Outcome = { match: BracketMatch; report: ConcludeReport }

async function fetchBracket(url: string): Promise<BracketMatch[]> {
  const response = await fetch(url, { cache: 'no-store' })
  if (!response.ok) throw new Error('Failed to load bracket')
  const data = (await response.json()) as { matches: BracketMatch[] }
  return data.matches
}

async function concludeMatch(matchId: string, scoreA: number, scoreB: number): Promise<ConcludeReport> {
  const response = await fetch(`/api/matches/${encodeURIComponent(matchId)}/conclude`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ scoreA, scoreB }),
  })
  const data = (await response.json().catch(() => null)) as { report?: ConcludeReport; error?: string } | null
  if (!response.ok || !data?.report) throw new Error(data?.error ?? 'Could not submit the result')
  return data.report
}

function ReportControl({
  match,
  onConcluded,
}: {
  match: BracketMatch
  onConcluded: (outcome: Outcome) => void
}) {
  const { data: session } = useSession()
  const [open, setOpen] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [scores, setScores] = useState({ a: '', b: '' })

  const reportable =
    match.canReport &&
    match.status !== 'complete' &&
    match.playerA &&
    match.playerB &&
    match.verificationStatus !== 'pending'
  if (!session?.user || !reportable) return null

  async function submit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    setPending(true)
    try {
      const report = await concludeMatch(match.id, Number(scores.a), Number(scores.b))
      setOpen(false)
      setScores({ a: '', b: '' })
      onConcluded({ match, report })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not submit the result')
    } finally {
      setPending(false)
    }
  }

  if (!open) {
    return (
      <div className="border-t border-border p-2">
        <Button variant="outline" size="sm" className="w-full" onClick={() => setOpen(true)}>
          Report result
        </Button>
      </div>
    )
  }

  const inputClass =
    'h-8 w-12 rounded-md border border-border bg-background px-2 text-center font-display text-sm tabular-nums outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50'

  return (
    <form onSubmit={submit} className="flex flex-col gap-2 border-t border-border p-2">
      <div className="flex items-center justify-between gap-2">
        <label className="flex min-w-0 flex-1 items-center justify-between gap-2 text-xs text-muted-foreground">
          <span className="truncate">{match.playerA?.tag}</span>
          <input
            type="number"
            inputMode="numeric"
            min={0}
            max={99}
            step={1}
            required
            value={scores.a}
            onChange={(e) => setScores((s) => ({ ...s, a: e.target.value }))}
            className={inputClass}
          />
        </label>
      </div>
      <label className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
        <span className="truncate">{match.playerB?.tag}</span>
        <input
          type="number"
          inputMode="numeric"
          min={0}
          max={99}
          step={1}
          required
          value={scores.b}
          onChange={(e) => setScores((s) => ({ ...s, b: e.target.value }))}
          className={inputClass}
        />
      </label>
      {error ? (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      ) : null}
      <div className="flex gap-2">
        <Button type="submit" size="sm" className="flex-1" disabled={pending}>
          {pending ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
          {pending ? 'Verifying' : 'Submit'}
        </Button>
        <Button type="button" variant="ghost" size="sm" disabled={pending} onClick={() => setOpen(false)}>
          Cancel
        </Button>
      </div>
    </form>
  )
}

const outcomeStyle = {
  verified: { icon: ShieldCheck, className: 'border-success/30 bg-success/10 text-success' },
  unverified: { icon: ShieldAlert, className: 'border-border bg-muted text-foreground' },
  disputed: { icon: TriangleAlert, className: 'border-destructive/30 bg-destructive/10 text-destructive' },
} as const

function OutcomeBanner({ outcome, onDismiss }: { outcome: Outcome; onDismiss: () => void }) {
  const { match, report } = outcome
  const { icon: Icon, className } = outcomeStyle[report.status]
  const winner = report.reportedWinner === 'A' ? match.playerA : match.playerB
  const headline =
    report.status === 'disputed'
      ? `${match.label ?? match.id}: result held for review`
      : `${match.label ?? match.id}: ${winner?.tag} wins${report.advancedTo ? ' and advances' : ''}`

  return (
    <div className={cn('flex items-start gap-3 rounded-xl border px-4 py-3 text-sm', className)}>
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{headline}</p>
        <p className="mt-0.5 text-pretty text-muted-foreground">{report.reason}</p>
      </div>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss result"
        className="rounded-md p-1 text-muted-foreground hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
      >
        <X className="size-4" aria-hidden="true" />
      </button>
    </div>
  )
}

export function LiveBracket({
  tournamentId,
  initialMatches,
  focusTag,
  allowReporting = false,
}: {
  tournamentId: string
  initialMatches: BracketMatch[]
  focusTag?: string
  allowReporting?: boolean
}) {
  const { data, error, mutate } = useSWR<BracketMatch[]>(`/api/tournaments/${tournamentId}/bracket`, fetchBracket, {
    fallbackData: initialMatches,
    refreshInterval: POLL_INTERVAL_MS,
    revalidateOnFocus: true,
  })
  const [outcome, setOutcome] = useState<Outcome | null>(null)
  const matches = data ?? initialMatches
  const offline = Boolean(error)

  function handleConcluded(next: Outcome) {
    setOutcome(next)
    void mutate()
  }

  return (
    <div className="flex flex-col gap-4">
      <p role="status" className="flex items-center gap-2 text-xs text-muted-foreground">
        <span
          className={cn('size-1.5 rounded-full', offline ? 'bg-destructive' : 'animate-pulse bg-success')}
          aria-hidden="true"
        />
        {offline ? 'Connection lost. Showing the last known bracket.' : 'Bracket updates live'}
      </p>
      {outcome ? <OutcomeBanner outcome={outcome} onDismiss={() => setOutcome(null)} /> : null}
      <TournamentBracket
        matches={matches}
        focusTag={focusTag}
        renderAction={
          allowReporting && !offline
            ? (match) => <ReportControl key={match.id} match={match} onConcluded={handleConcluded} />
            : undefined
        }
      />
    </div>
  )
}
