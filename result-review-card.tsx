'use client'

import { useState, useTransition } from 'react'
import { reviewResultAction } from '@/app/actions/lobby'
import { Button } from '@/components/ui/button'
import type { PendingResult } from '@/lib/lobby'

export function ResultReviewCard({ item, reviewable }: { item: PendingResult; reviewable: boolean }) {
  const { match } = item
  const [winner, setWinner] = useState<string>(match.winnerSide ?? 'A')
  const [reviewNote, setReviewNote] = useState('')
  const [error, setError] = useState('')
  const [pending, startTransition] = useTransition()

  const decide = (decision: 'verify' | 'reject') => {
    setError('')
    startTransition(async () => {
      const res = await reviewResultAction(match.id, decision, winner, reviewNote)
      if (res.error) setError(res.error)
    })
  }

  return (
    <li className="flex flex-col gap-3 rounded-xl border border-border bg-card/70 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-semibold">{match.game || 'Unknown game'}</p>
          <p className="text-xs text-muted-foreground">
            {match.notForFame ? 'Not for Fame' : 'Standard'} · {match.format} · {match.players.map((p) => p.name).join(' vs ')}
          </p>
        </div>
        <p className="text-sm">
          Reported winner: <span className="font-semibold">Side {match.winnerSide ?? '?'}</span>
          {item.scoreA !== null && item.scoreB !== null ? ` (${item.scoreA} - ${item.scoreB})` : ''}
        </p>
      </div>

      <ul className="flex flex-col gap-1 text-xs text-muted-foreground">
        {item.reports.map((r) => (
          <li key={r.userId}>
            {r.name} ({r.side ?? 'no side'}) says Side {r.winnerSide} won{r.note ? `: ${r.note}` : ''}
          </li>
        ))}
      </ul>

      {reviewable ? (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-end gap-3">
            <label className="flex flex-col gap-1 text-xs text-muted-foreground">
              Final winner
              <select value={winner} onChange={(e) => setWinner(e.target.value)} className="h-9 rounded-lg border border-input bg-secondary px-2 text-sm text-foreground">
                <option value="A">Side A</option>
                <option value="B">Side B</option>
              </select>
            </label>
            <label className="flex min-w-48 flex-1 flex-col gap-1 text-xs text-muted-foreground">
              Review note
              <input value={reviewNote} onChange={(e) => setReviewNote(e.target.value)} maxLength={500} className="h-9 rounded-lg border border-input bg-secondary px-3 text-sm text-foreground" />
            </label>
          </div>
          <div className="flex gap-2">
            <Button disabled={pending} onClick={() => decide('verify')}>Verify and award points</Button>
            <Button variant="destructive" disabled={pending} onClick={() => decide('reject')}>Reject</Button>
          </div>
          {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">Status: {match.resultStatus}</p>
      )}
    </li>
  )
}
