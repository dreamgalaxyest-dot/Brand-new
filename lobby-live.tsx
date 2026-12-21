'use client'

import { useEffect, useState, useTransition } from 'react'
import Link from 'next/link'
import { Check, Radio, Swords, Trophy, X } from 'lucide-react'
import {
  admitPlayersAction,
  joinLobbyAction,
  leaveLobbyAction,
  rejectPlayerAction,
  startLobbyAction,
  submitResultAction,
  updateSetupAction,
  type LobbyActionState,
} from '@/app/actions/lobby'
import { Panel } from '@/components/panel'
import { StreamEmbed } from '@/components/stream-embed'
import { Button } from '@/components/ui/button'
import type { AutoMatch, LobbyFormat } from '@/lib/queue'
import { cn } from '@/lib/utils'

const STATUS_COPY: Record<AutoMatch['status'], string> = {
  matched: 'Set up the match, pick your side and wait for the host to admit everyone.',
  live: 'The match is live. Join the host on their live stream and play.',
  stopped: 'An admin stopped this match.',
  complete: 'This match is complete.',
  cancelled: 'This lobby was cancelled.',
}

const FORMATS: { id: LobbyFormat; label: string }[] = [
  { id: 'team', label: 'Team' },
  { id: '1v1', label: '1v1' },
  { id: 'koth', label: 'King of the Hill' },
]

const fieldClass =
  'h-9 w-full rounded-lg border border-input bg-secondary px-3 text-sm focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none'

export function LobbyLive({ initial, viewerId }: { initial: AutoMatch; viewerId: string }) {
  const [match, setMatch] = useState<AutoMatch | null>(initial)
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState('')

  const [format, setFormat] = useState<LobbyFormat>(initial.format)
  const [game, setGame] = useState(initial.game)
  const [notForFame, setNotForFame] = useState(initial.notForFame)
  const [streamUrl, setStreamUrl] = useState(initial.stream?.url ?? '')

  const [winner, setWinner] = useState<'A' | 'B' | ''>('')
  const [scoreA, setScoreA] = useState('')
  const [scoreB, setScoreB] = useState('')
  const [note, setNote] = useState('')

  useEffect(() => {
    const source = new EventSource(`/api/queue/lobby/${initial.id}/stream`)
    source.addEventListener('match', (event) => setMatch(JSON.parse((event as MessageEvent).data)))
    return () => source.close()
  }, [initial.id])

  const act = (work: () => Promise<LobbyActionState>) => {
    setError('')
    startTransition(async () => {
      const res = await work()
      if (res.error) setError(res.error)
    })
  }

  if (!match) {
    return (
      <Panel title="Match removed">
        <p className="text-sm text-muted-foreground">An admin deleted this lobby.</p>
        <Button className="mt-4" render={<Link href="/matchmaking" />}>Back to matchmaking</Button>
      </Panel>
    )
  }

  const isHost = match.hostId === viewerId
  const me = match.members.find((m) => m.id === viewerId)
  const setupOpen = match.status === 'matched'
  const waiting = match.members.filter((m) => m.state === 'pending')
  const hasPending = waiting.length > 0
  const resultOpen = match.status === 'live' && match.resultStatus !== 'verified' && !!me && me.state === 'admitted'

  return (
    <div className="flex flex-col gap-6">
      <Panel title={match.notForFame ? 'Not for Fame match' : 'Match lobby'}>
        <p role="status" className="text-sm text-muted-foreground">{STATUS_COPY[match.status]}</p>
        {match.notForFame ? (
          <p className="mt-2 text-xs text-accent">
            Bragging rights only: #BR and #SR points are awarded. Backing is disabled for this match.
          </p>
        ) : null}
        {error ? <p role="alert" className="mt-3 text-sm text-destructive">{error}</p> : null}
      </Panel>

      {setupOpen && isHost ? (
        <Panel title="Match setup" description="Choose how you want to play, then connect your live stream.">
          <div className="flex flex-col gap-4">
            <fieldset className="flex flex-col gap-2">
              <legend className="text-xs font-medium text-muted-foreground">Match type</legend>
              <div className="flex flex-wrap gap-2">
                {FORMATS.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    aria-pressed={format === f.id}
                    onClick={() => setFormat(f.id)}
                    className={cn(
                      'rounded-full border border-border px-3 py-1.5 text-xs font-medium text-muted-foreground hover:text-foreground',
                      format === f.id && 'border-primary/50 bg-primary/15 text-foreground',
                    )}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </fieldset>
            <label className="flex flex-col gap-1.5 text-sm">
              <span className="text-xs font-medium text-muted-foreground">Game</span>
              <input value={game} onChange={(e) => setGame(e.target.value)} maxLength={60} placeholder="NBA 2K27" className={fieldClass} />
            </label>
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" checked={notForFame} onChange={(e) => setNotForFame(e.target.checked)} className="mt-1" />
              <span>
                Not for Fame (bragging rights only)
                <span className="block text-xs text-muted-foreground">Only #BR and #SR points are awarded and nobody can back the match. Requires a live stream.</span>
              </span>
            </label>
            <label className="flex flex-col gap-1.5 text-sm">
              <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                <Radio className="size-3.5" aria-hidden="true" /> Go Live: YouTube or Twitch URL
              </span>
              <input value={streamUrl} onChange={(e) => setStreamUrl(e.target.value)} placeholder="https://www.twitch.tv/yourchannel" className={fieldClass} />
            </label>
            <Button
              disabled={pending}
              onClick={() => act(() => updateSetupAction(match.id, { format, game, notForFame, streamUrl }))}
              className="self-start"
            >
              {pending ? 'Saving...' : 'Save setup'}
            </Button>
          </div>
        </Panel>
      ) : (
        <Panel title="Match setup">
          <dl className="grid gap-2 text-sm sm:grid-cols-3">
            <div><dt className="text-xs text-muted-foreground">Type</dt><dd>{FORMATS.find((f) => f.id === match.format)?.label}</dd></div>
            <div><dt className="text-xs text-muted-foreground">Game</dt><dd>{match.game || 'Not chosen yet'}</dd></div>
            <div><dt className="text-xs text-muted-foreground">Region</dt><dd>{match.region || 'Anywhere'}</dd></div>
          </dl>
        </Panel>
      )}

      {match.stream ? (
        <Panel title="Live stream" description={`Hosted on ${match.stream.platform === 'twitch' ? 'Twitch' : 'YouTube'}`}>
          <StreamEmbed url={match.stream.url} title="Match live stream" />
        </Panel>
      ) : null}

      <Panel title="Sides">
        <div className="grid gap-4 sm:grid-cols-2">
          {(['A', 'B'] as const).map((side) => (
            <div key={side} className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold">Side {side}</h3>
                {setupOpen && !me ? (
                  <Button size="sm" disabled={pending} onClick={() => act(() => joinLobbyAction(match.id, side))}>
                    Join
                  </Button>
                ) : null}
              </div>
              <ul className="flex flex-col gap-2">
                {match.members.filter((m) => m.side === side).map((m) => (
                  <li key={m.id} className="flex items-center gap-2 rounded-lg bg-secondary/50 px-3 py-2 text-sm">
                    <Swords className="size-4 text-primary" aria-hidden="true" />
                    <span className="font-medium">{m.name}</span>
                    {m.id === viewerId ? <span className="text-xs text-muted-foreground">(you)</span> : null}
                    {m.id === match.hostId ? <span className="text-xs text-accent">host</span> : null}
                    {m.state !== 'admitted' ? <span className="text-xs text-muted-foreground">{m.state === 'pending' ? 'waiting' : 'invited'}</span> : null}
                    {isHost && setupOpen && m.state === 'pending' ? (
                      <span className="ml-auto flex gap-1">
                        <Button size="icon-sm" variant="outline" aria-label={`Admit ${m.name}`} disabled={pending} onClick={() => act(() => admitPlayersAction(match.id, m.id))}>
                          <Check className="size-4" />
                        </Button>
                        <Button size="icon-sm" variant="outline" aria-label={`Remove ${m.name}`} disabled={pending} onClick={() => act(() => rejectPlayerAction(match.id, m.id))}>
                          <X className="size-4" />
                        </Button>
                      </span>
                    ) : null}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        {setupOpen ? (
          <div className="mt-5 flex flex-wrap gap-2">
            {isHost && hasPending ? (
              <Button disabled={pending} onClick={() => act(() => admitPlayersAction(match.id, 'all'))}>Admit all</Button>
            ) : null}
            {isHost ? (
              <Button variant="outline" disabled={pending} onClick={() => act(() => startLobbyAction(match.id))}>Start match now</Button>
            ) : null}
            {me ? (
              <Button variant="outline" disabled={pending} onClick={() => act(() => leaveLobbyAction(match.id))}>
                {isHost ? 'Cancel lobby' : 'Leave lobby'}
              </Button>
            ) : null}
          </div>
        ) : null}
      </Panel>

      {resultOpen ? (
        <Panel title="Log the result" description="Once the match ends, report the outcome. An admin will review and finalize it.">
          {match.resultStatus === 'submitted' ? (
            <p role="status" className="text-sm text-muted-foreground">Result submitted. An admin is reviewing it.</p>
          ) : (
            <form
              className="flex flex-col gap-4"
              onSubmit={(e) => {
                e.preventDefault()
                act(() => submitResultAction(match.id, { winnerSide: winner, scoreA, scoreB, note }))
              }}
            >
              {match.resultStatus === 'rejected' ? <p className="text-sm text-destructive">The last result was rejected. Please resubmit.</p> : null}
              <fieldset className="flex gap-2">
                <legend className="mb-2 text-xs font-medium text-muted-foreground">Winner</legend>
                {(['A', 'B'] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    aria-pressed={winner === s}
                    onClick={() => setWinner(s)}
                    className={cn('rounded-full border border-border px-3 py-1.5 text-xs font-medium text-muted-foreground', winner === s && 'border-primary/50 bg-primary/15 text-foreground')}
                  >
                    Side {s}
                  </button>
                ))}
              </fieldset>
              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1.5 text-xs text-muted-foreground">Side A score
                  <input inputMode="numeric" value={scoreA} onChange={(e) => setScoreA(e.target.value)} className={fieldClass} />
                </label>
                <label className="flex flex-col gap-1.5 text-xs text-muted-foreground">Side B score
                  <input inputMode="numeric" value={scoreB} onChange={(e) => setScoreB(e.target.value)} className={fieldClass} />
                </label>
              </div>
              <label className="flex flex-col gap-1.5 text-xs text-muted-foreground">Notes (optional)
                <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} rows={3} className="rounded-lg border border-input bg-secondary px-3 py-2 text-sm" />
              </label>
              <Button type="submit" disabled={pending || !winner} className="self-start">
                <Trophy className="size-4" aria-hidden="true" /> Submit result
              </Button>
            </form>
          )}
        </Panel>
      ) : null}

      {match.resultStatus === 'verified' ? (
        <Panel title="Result verified">
          <p className="text-sm text-muted-foreground">Side {match.winnerSide} won. Points were awarded.</p>
        </Panel>
      ) : null}
    </div>
  )
}
