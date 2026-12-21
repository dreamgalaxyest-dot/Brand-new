'use client'

import { useActionState } from 'react'
import { startTournamentAction, type ActionState } from '@/app/actions/firestore'
import { Button } from '@/components/ui/button'

export function TournamentStartForm({ eventId, format }: { eventId: string; format: string }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(startTournamentAction.bind(null, eventId), {})
  const noun = format === 'Team' ? 'team' : 'player'
  return (
    <form action={action} className="flex flex-col gap-3">
      <label className="flex flex-col gap-1.5 text-sm font-medium">
        Entrants, one {noun} per line, in seed order (2, 4, 8 or 16)
        <textarea
          name="players"
          rows={6}
          required
          className="w-full rounded-lg border border-input bg-secondary/60 px-3 py-2 font-mono text-sm focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          placeholder={format === 'Team' ? 'Team Nova\nTeam Orion\nTeam Vega\nTeam Lyra' : 'NovaKid\nOrionX\nVegaPro\nLyra'}
        />
      </label>
      <div className="flex items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? 'Starting...' : 'Start tournament'}
        </Button>
        <p role="status" className="text-sm">
          {state.error ? <span className="text-destructive">{state.error}</span> : null}
          {state.ok ? <span className="text-success">Tournament is live.</span> : null}
        </p>
      </div>
    </form>
  )
}
