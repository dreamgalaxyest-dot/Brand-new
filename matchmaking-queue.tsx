'use client'

import { useCallback, useEffect, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2, MapPin, Swords, Users } from 'lucide-react'
import { joinQueueAction, leaveQueueAction } from '@/app/actions/firestore'
import { Button } from '@/components/ui/button'
import { useQueue } from '@/components/queue-provider'
import { cn } from '@/lib/utils'

type Mode = 'team' | 'duel'

const modes = [
  { id: 'team' as const, label: 'Team', description: 'Squad up and play team vs team', icon: Users },
  { id: 'duel' as const, label: '1v1 Duel', description: 'Head-to-head match', icon: Swords },
]

function formatTime(seconds: number) {
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  return `${m}:${s.toString().padStart(2, '0')}`
}

/** Reads and writes the same Firestore-backed queue snapshot the header badge uses. */
export function MatchmakingQueue({ compact = false, hometown = '' }: { compact?: boolean; hometown?: string }) {
  const { snapshot, refresh } = useQueue()
  const router = useRouter()
  const [mode, setMode] = useState<Mode>('duel')
  const [error, setError] = useState<string>()
  const [pending, startTransition] = useTransition()
  const [now, setNow] = useState(() => Date.now())

  const mine = snapshot.mine
  const searching = mine !== null
  const activeMode = mine?.mode ?? mode
  const activeRegion = mine?.region || hometown || 'Hometown not set'
  const elapsed = mine ? Math.max(0, Math.floor((now - new Date(mine.joinedAt).getTime()) / 1000)) : 0

  useEffect(() => {
    if (!searching) return
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [searching])

  const enterLobby = useCallback((id: string) => router.push(`/matchmaking/lobby/${id}`), [router])

  // Firestore onSnapshot (via SSE) tells a waiting player the instant someone pairs with them.
  useEffect(() => {
    if (!searching) return
    const source = new EventSource('/api/queue/stream')
    source.addEventListener('booking', (event) => {
      const { matchId } = JSON.parse((event as MessageEvent).data) as { matchId: string | null }
      if (matchId) enterLobby(matchId)
    })
    return () => source.close()
  }, [searching, enterLobby])

  // Polling fallback if the live stream is blocked or dropped.
  useEffect(() => {
    if (snapshot.matchId) enterLobby(snapshot.matchId)
  }, [snapshot.matchId, enterLobby])

  const toggleQueue = () => {
    setError(undefined)
    startTransition(async () => {
      const result = searching ? await leaveQueueAction() : await joinQueueAction(mode)
      if (result.error) setError(result.error)
      else if (result.id) return enterLobby(result.id)
      await refresh()
    })
  }

  return (
    <div className="flex flex-col gap-5">
      <fieldset disabled={searching || pending} className="grid gap-3 sm:grid-cols-2">
        <legend className="sr-only">Queue mode</legend>
        {modes.map(({ id, label, description, icon: Icon }) => (
          <label
            key={id}
            className={cn(
              'flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition-colors has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50',
              activeMode === id ? 'border-primary bg-primary/10' : 'border-border bg-secondary/40 hover:bg-secondary',
              searching && 'cursor-not-allowed opacity-60',
            )}
          >
            <input
              type="radio"
              name="queue-mode"
              value={id}
              checked={activeMode === id}
              onChange={() => setMode(id)}
              className="sr-only"
            />
            <span
              className={cn(
                'flex size-9 shrink-0 items-center justify-center rounded-lg',
                activeMode === id ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground',
              )}
            >
              <Icon className="size-4" aria-hidden="true" />
            </span>
            <span className="flex flex-col">
              <span className="font-display font-semibold">{label}</span>
              {!compact ? <span className="text-xs text-muted-foreground">{description}</span> : null}
            </span>
          </label>
        ))}
      </fieldset>

      <div className="flex flex-wrap items-end gap-4">
        <div className="flex flex-col gap-1.5 text-sm">
          <span className="text-xs font-medium text-muted-foreground">Your hometown</span>
          <span className="flex h-9 items-center gap-2 rounded-lg border border-input bg-secondary px-3 text-sm">
            <MapPin className="size-3.5 text-accent" aria-hidden="true" />
            {activeRegion}
          </span>
          {!hometown && !mine ? (
            <a href="/profile" className="text-xs text-primary underline-offset-2 hover:underline">
              Add your city and state on your profile
            </a>
          ) : null}
        </div>
        <div className="flex gap-6 text-sm">
          {modes.map(({ id, label }) => (
            <div key={id}>
              <p className="text-xs text-muted-foreground">{label} queue</p>
              <p className="flex items-center gap-1.5 font-display font-semibold tabular-nums">
                <Users className="size-3.5 text-accent" aria-hidden="true" />
                {snapshot.counts[id].toLocaleString()}
              </p>
            </div>
          ))}
        </div>
      </div>

      <div
        aria-live="polite"
        className="flex flex-col items-center gap-4 rounded-xl border border-border bg-secondary/40 p-5 text-center sm:flex-row sm:text-left"
      >
        {searching ? (
          <div className="flex flex-1 items-center gap-3">
            <Loader2 className="size-5 animate-spin text-primary" aria-hidden="true" />
            <div>
              <p className="font-display font-semibold">Searching for an opponent…</p>
              <p className="text-xs text-muted-foreground tabular-nums">
                {formatTime(elapsed)} elapsed · {activeRegion}
              </p>
            </div>
          </div>
        ) : (
          <p className="flex-1 text-sm text-muted-foreground">
            Join the {activeMode === 'duel' ? '1v1 duel' : 'team'} queue. Players from {activeRegion} are matched with you first.
          </p>
        )}
        <Button
          variant={searching ? 'outline' : 'default'}
          size="lg"
          onClick={toggleQueue}
          disabled={pending}
          className="w-full px-6 sm:w-auto"
        >
          {pending ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
          {searching ? 'Leave queue' : 'Find match'}
        </Button>
      </div>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  )
}
