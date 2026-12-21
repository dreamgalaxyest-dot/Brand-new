'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Ban, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Modal, fieldClass } from '@/components/ui/modal'
import type { CancelImpact } from '@/lib/match-cancellation'
import { formatDollars } from '@/lib/progression'

type Step = 'loading' | 'review' | 'confirm' | 'done'

export function CancelMatchDialog({ matchId, title, disabled }: { matchId: string; title: string; disabled?: boolean }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [step, setStep] = useState<Step>('loading')
  const [impact, setImpact] = useState<CancelImpact | null>(null)
  const [reason, setReason] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [summary, setSummary] = useState<string | null>(null)

  async function show() {
    setOpen(true)
    setStep('loading')
    setError(null)
    setReason('')
    try {
      const res = await fetch(`/api/admin/matches/${matchId}/cancel`, { cache: 'no-store' })
      const body = await res.json()
      if (!res.ok) throw new Error(body.error ?? 'Could not load the impact summary.')
      setImpact(body)
      setStep('review')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load the impact summary.')
      setStep('review')
    }
  }

  async function submit() {
    setPending(true)
    setError(null)
    try {
      const res = await fetch(`/api/admin/matches/${matchId}/cancel`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: reason.trim(), confirm: true }),
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(body.error ?? 'Cancellation failed.')
      setSummary(
        `Refunded ${formatDollars(body.refundedCents)} to ${body.usersRefunded} ${body.usersRefunded === 1 ? 'user' : 'users'}, reverted ${body.reversals} rating ${body.reversals === 1 ? 'entry' : 'entries'}, notified ${body.notified}.`,
      )
      setStep('done')
      router.refresh()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Cancellation failed.')
    } finally {
      setPending(false)
    }
  }

  const reasonValid = reason.trim().length >= 5

  return (
    <>
      <Button size="sm" variant="destructive" disabled={disabled} onClick={show} className="px-3">
        <Ban aria-hidden="true" />
        Cancel &amp; refund
      </Button>
      <Modal
        open={open}
        onClose={() => !pending && setOpen(false)}
        title={step === 'done' ? 'Match cancelled' : 'Cancel match'}
        description={title}
      >
        <div className="flex flex-col gap-4 overflow-y-auto px-5 py-4">
          {step === 'loading' ? (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" aria-hidden="true" /> Calculating impact…
            </p>
          ) : null}

          {step === 'review' && impact ? (
            <>
              <dl className="grid grid-cols-3 gap-3 text-center">
                <div className="rounded-lg border border-border p-3">
                  <dt className="text-xs text-muted-foreground">Backers refunded</dt>
                  <dd className="font-display text-xl font-bold">{impact.backerCount}</dd>
                </div>
                <div className="rounded-lg border border-border p-3">
                  <dt className="text-xs text-muted-foreground">Total refund</dt>
                  <dd className="font-display text-xl font-bold">{formatDollars(impact.refundCents)}</dd>
                </div>
                <div className="rounded-lg border border-border p-3">
                  <dt className="text-xs text-muted-foreground">Players reverted</dt>
                  <dd className="font-display text-xl font-bold">{new Set(impact.reversals.map((r) => r.userId)).size}</dd>
                </div>
              </dl>
              {impact.reversals.length ? (
                <ul className="flex flex-col gap-1 text-sm">
                  {impact.reversals.map((r) => (
                    <li key={`${r.userId}-${r.type}`} className="flex justify-between gap-3">
                      <span>{r.userName}</span>
                      <span className="text-muted-foreground">
                        -{r.points} {r.type.toUpperCase()} points
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">No rating points were awarded for this match.</p>
              )}
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-muted-foreground">Cancellation reason (shown to affected users)</span>
                <textarea
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  rows={3}
                  maxLength={300}
                  className={fieldClass}
                  placeholder="e.g. Host disconnected before the match started"
                />
              </label>
            </>
          ) : null}

          {step === 'confirm' && impact ? (
            <p className="text-sm leading-relaxed">
              This will refund <strong>{formatDollars(impact.refundCents)}</strong> to {impact.backerCount} backer
              {impact.backerCount === 1 ? '' : 's'}, revert rating points, and notify everyone involved. It cannot be undone.
            </p>
          ) : null}

          {step === 'done' ? <p className="text-sm">{summary}</p> : null}

          {error ? (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          ) : null}

          <div className="flex justify-end gap-2">
            {step === 'review' && impact ? (
              <>
                <Button variant="outline" size="lg" onClick={() => setOpen(false)}>
                  Keep match
                </Button>
                <Button variant="destructive" size="lg" disabled={!reasonValid} onClick={() => setStep('confirm')}>
                  Continue
                </Button>
              </>
            ) : null}
            {step === 'confirm' ? (
              <>
                <Button variant="outline" size="lg" disabled={pending} onClick={() => setStep('review')}>
                  Back
                </Button>
                <Button variant="destructive" size="lg" disabled={pending} onClick={submit}>
                  {pending ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
                  Confirm cancellation
                </Button>
              </>
            ) : null}
            {step === 'done' ? (
              <Button size="lg" onClick={() => setOpen(false)}>
                Done
              </Button>
            ) : null}
            {step === 'review' && !impact ? (
              <Button variant="outline" size="lg" onClick={() => setOpen(false)}>
                Close
              </Button>
            ) : null}
          </div>
        </div>
      </Modal>
    </>
  )
}
