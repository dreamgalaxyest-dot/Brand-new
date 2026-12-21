'use client'

import { useActionState, useEffect, useRef, useState } from 'react'
import { createEventAction, type ActionState } from '@/app/actions/firestore'
import { Button } from '@/components/ui/button'
import { TOURNAMENT_FORMATS } from '@/lib/tournament-formats'

const field =
  'w-full rounded-lg border border-input bg-secondary/60 px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none'

export function TournamentCreateForm() {
  const [state, action, pending] = useActionState<ActionState, FormData>(createEventAction, {})
  const [format, setFormat] = useState<string>(TOURNAMENT_FORMATS[0].id)
  const formRef = useRef<HTMLFormElement>(null)

  useEffect(() => {
    if (state.ok) formRef.current?.reset()
  }, [state])

  const hint = TOURNAMENT_FORMATS.find((f) => f.id === format)?.hint

  return (
    <form ref={formRef} action={action} className="grid gap-4 sm:grid-cols-2">
      <input type="hidden" name="status" value="upcoming" />
      <label className="flex flex-col gap-1.5 text-sm font-medium sm:col-span-2">
        Tournament name
        <input name="name" required maxLength={80} className={field} placeholder="Friday Night Showdown" />
      </label>
      <label className="flex flex-col gap-1.5 text-sm font-medium">
        Game
        <input name="game" required maxLength={40} className={field} placeholder="Street Fighter 6" />
      </label>
      <label className="flex flex-col gap-1.5 text-sm font-medium">
        Format
        <select name="format" value={format} onChange={(e) => setFormat(e.target.value)} className={field}>
          {TOURNAMENT_FORMATS.map((f) => (
            <option key={f.id} value={f.id}>
              {f.label}
            </option>
          ))}
        </select>
        <span className="text-xs font-normal text-muted-foreground">{hint}</span>
      </label>
      <label className="flex flex-col gap-1.5 text-sm font-medium">
        {format === 'Team' ? 'Max teams' : 'Max players'}
        <input name="maxPlayers" type="number" min={2} max={16} defaultValue={8} required className={field} />
      </label>
      <label className="flex flex-col gap-1.5 text-sm font-medium">
        Prize (optional)
        <input name="prize" maxLength={30} className={field} placeholder="$250" />
      </label>
      <label className="flex flex-col gap-1.5 text-sm font-medium sm:col-span-2">
        Start time (optional)
        <input name="startsAt" type="datetime-local" className={field} />
      </label>
      <div className="flex items-center gap-3 sm:col-span-2">
        <Button type="submit" disabled={pending}>
          {pending ? 'Creating...' : 'Create tournament'}
        </Button>
        <p role="status" className="text-sm">
          {state.error ? <span className="text-destructive">{state.error}</span> : null}
          {state.ok ? <span className="text-success">Tournament created. Add entrants and start it below.</span> : null}
        </p>
      </div>
    </form>
  )
}
