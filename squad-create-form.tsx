'use client'

import { useActionState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2 } from 'lucide-react'
import { createSquadAction } from '@/app/actions/phase2'
import type { ActionState } from '@/app/actions/phase1'
import { Button } from '@/components/ui/button'
import { CATEGORIES, PLATFORMS } from '@/lib/game-catalog'

const fieldClass =
  'w-full rounded-lg border border-input bg-secondary/60 px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none'

export function SquadCreateForm({ maxSize }: { maxSize: number }) {
  const router = useRouter()
  const [state, action, pending] = useActionState<ActionState, FormData>(createSquadAction, {})

  useEffect(() => {
    if (state.ok && state.id) router.push(`/squads/${state.id}`)
  }, [state, router])

  return (
    <form action={action} className="grid gap-4 sm:grid-cols-2">
      <label className="flex flex-col gap-1.5">
        <span className="text-xs font-medium text-muted-foreground">Squad name</span>
        <input name="name" required minLength={3} maxLength={30} placeholder="Midnight Runners" className={fieldClass} />
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="text-xs font-medium text-muted-foreground">Main category</span>
        <select name="category" defaultValue="" className={fieldClass}>
          <option value="">Any category</option>
          {CATEGORIES.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </select>
      </label>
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
        <span className="text-xs font-medium text-muted-foreground">Your gamertag on that platform</span>
        <input name="gamertag" required minLength={2} maxLength={32} placeholder="Gamertag" className={fieldClass} />
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="text-xs font-medium text-muted-foreground">Roster size</span>
        <select name="maxSize" defaultValue="4" className={fieldClass}>
          {Array.from({ length: maxSize - 1 }, (_, i) => i + 2).map((n) => (
            <option key={n} value={n}>
              {n} players
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="text-xs font-medium text-muted-foreground">Recruiting</span>
        <select name="open" defaultValue="open" className={fieldClass}>
          <option value="open">Open: anyone can request to join</option>
          <option value="closed">Closed: not accepting requests</option>
        </select>
      </label>
      <label className="flex flex-col gap-1.5 sm:col-span-2">
        <span className="text-xs font-medium text-muted-foreground">Description (optional)</span>
        <textarea name="description" rows={2} maxLength={200} placeholder="Playstyle, schedule, what you are looking for" className={fieldClass} />
      </label>
      <p className="text-xs text-muted-foreground sm:col-span-2">
        Squads are cross-platform. Teammates talk over their own platform party chat or in-game voice.
      </p>
      <div className="flex items-center justify-end gap-3 sm:col-span-2">
        {state.error ? (
          <span role="alert" className="text-sm text-destructive">
            {state.error}
          </span>
        ) : null}
        <Button type="submit" size="lg" disabled={pending} className="px-5">
          {pending ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
          Create squad
        </Button>
      </div>
    </form>
  )
}
