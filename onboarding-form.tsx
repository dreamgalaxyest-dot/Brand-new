'use client'

import { useActionState, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2 } from 'lucide-react'
import { completeOnboardingAction, type ActionState } from '@/app/actions/phase1'
import { UsernameField } from '@/components/username-field'
import { Button } from '@/components/ui/button'
import { US_STATES } from '@/lib/us-states'
import { cn } from '@/lib/utils'

const fieldClass =
  'w-full rounded-lg border border-input bg-secondary/60 px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none'

const MODES = [
  { id: 'competitor', title: 'Competitor', body: 'Play ranked matches and tournaments. Daily backing quota applies after your first match.' },
  { id: 'fan', title: 'Fan', body: 'Spectate and back freely with no daily quota. Backing earns 2x Backer Rating.' },
] as const

export function OnboardingForm({ next, defaultTag }: { next: string; defaultTag: string }) {
  const router = useRouter()
  const [mode, setMode] = useState<'competitor' | 'fan'>('competitor')
  const [state, action, pending] = useActionState<ActionState, FormData>(completeOnboardingAction, {})

  useEffect(() => {
    if (state.ok) {
      router.push(next)
      router.refresh()
    }
  }, [state.ok, next, router])

  return (
    <form action={action} className="flex w-full flex-col gap-5 rounded-2xl border border-border bg-card p-6">
      <UsernameField defaultValue={defaultTag} />

      <div className="grid grid-cols-2 gap-3">
        <label className="flex flex-col gap-1.5">
          <span className="text-xs font-medium text-muted-foreground">City</span>
          <input name="city" required maxLength={60} autoComplete="address-level2" className={fieldClass} />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-xs font-medium text-muted-foreground">State</span>
          <select name="state" required defaultValue="" className={fieldClass}>
            <option value="" disabled>
              Select
            </option>
            {US_STATES.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-xs font-medium text-muted-foreground">How do you want to play?</legend>
        {MODES.map((m) => (
          <label
            key={m.id}
            className={cn(
              'flex cursor-pointer flex-col gap-1 rounded-lg border p-3 has-focus-visible:ring-3 has-focus-visible:ring-ring/50',
              mode === m.id ? 'border-primary bg-primary/10' : 'border-border',
            )}
          >
            <span className="flex items-center gap-2 text-sm font-semibold">
              <input
                type="radio"
                name="mode"
                value={m.id}
                checked={mode === m.id}
                onChange={() => setMode(m.id)}
                className="accent-primary"
              />
              {m.title}
            </span>
            <span className="pl-6 text-xs text-muted-foreground">{m.body}</span>
          </label>
        ))}
        <p className="text-xs text-muted-foreground">You can switch modes any time from your dashboard.</p>
      </fieldset>

      <p className="rounded-lg border border-border bg-secondary/40 p-3 text-xs text-muted-foreground">
        Identity verification (including SSN) will be handled by Stripe Identity before your first payout. Dream Galaxy never
        collects or stores your SSN.
      </p>

      {state.error ? (
        <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {state.error}
        </p>
      ) : null}

      <Button type="submit" size="lg" disabled={pending}>
        {pending ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
        Finish setup
      </Button>
    </form>
  )
}
