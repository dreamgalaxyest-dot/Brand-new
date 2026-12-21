'use client'

import { useActionState } from 'react'
import { Check, Loader2 } from 'lucide-react'
import { requestToJoinSquadAction } from '@/app/actions/phase2'
import type { ActionState } from '@/app/actions/phase1'
import { Button } from '@/components/ui/button'
import { PLATFORMS } from '@/lib/game-catalog'

const fieldClass =
  'w-full rounded-lg border border-input bg-secondary/60 px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none'

export function SquadRequestForm({ squadId }: { squadId: string }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(requestToJoinSquadAction.bind(null, squadId), {})

  if (state.ok) {
    return (
      <p role="status" className="flex items-center gap-2 text-sm text-success">
        <Check className="size-4" aria-hidden="true" />
        Request sent. Every squad member must accept before you join.
      </p>
    )
  }

  return (
    <form action={action} className="grid gap-4 sm:grid-cols-2">
      <label className="flex flex-col gap-1.5">
        <span className="text-xs font-medium text-muted-foreground">Your platform</span>
        <select name="platform" defaultValue="playstation" className={fieldClass}>
          {PLATFORMS.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="text-xs font-medium text-muted-foreground">Gamertag</span>
        <input name="gamertag" required minLength={2} maxLength={32} className={fieldClass} />
      </label>
      <label className="flex flex-col gap-1.5 sm:col-span-2">
        <span className="text-xs font-medium text-muted-foreground">Message to the squad (optional)</span>
        <textarea name="message" rows={2} maxLength={200} placeholder="Your playstyle and availability" className={fieldClass} />
      </label>
      <div className="flex items-center justify-end gap-3 sm:col-span-2">
        {state.error ? (
          <span role="alert" className="text-sm text-destructive">
            {state.error}
          </span>
        ) : null}
        <Button type="submit" size="lg" disabled={pending} className="px-5">
          {pending ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
          Request to join
        </Button>
      </div>
    </form>
  )
}
