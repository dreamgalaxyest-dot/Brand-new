'use client'

import { useCallback, useState } from 'react'
import { LogOut } from 'lucide-react'
import { useLiveSession } from '@/hooks/use-live-session'
import { BroadcastControls } from './broadcast-controls'
import { FeedTile } from './feed-tile'
import { HealthPanel, ViewerCount } from './health-panel'
import { JoinPanel } from './join-panel'
import { ParticipantsList } from './participants-list'

function StageGlow({ live }: { live: boolean }) {
  return (
    <div
      aria-hidden="true"
      data-live={live}
      className="stage-glow pointer-events-none absolute inset-0 -z-10"
    />
  )
}

export function LiveRoom({
  matchId,
  defaultName,
  signedIn,
}: {
  matchId: string
  defaultName: string
  signedIn: boolean
}) {
  const { session, state } = useLiveSession(matchId)
  const [playbackMuted, setPlaybackMuted] = useState<Record<string, boolean>>({})

  const nameFor = useCallback(
    (peerId: string) => state.peers.find((p) => p.peerId === peerId)?.displayName ?? 'Peer',
    [state.peers],
  )
  const togglePlayback = useCallback(
    (peerId: string) => setPlaybackMuted((m) => ({ ...m, [peerId]: !m[peerId] })),
    [],
  )

  if (state.phase !== 'joined' || !state.self) {
    return (
      <div className="relative isolate">
        <StageGlow live={false} />
        <JoinPanel
          defaultName={defaultName}
          signInHref={`/sign-in?next=${encodeURIComponent(`/live/${matchId}`)}`}
          signedIn={signedIn}
          joining={state.phase === 'joining'}
          error={state.error}
          onJoin={(role, name) => void session.join(role, name)}
        />
      </div>
    )
  }

  const isCompetitor = state.self.role === 'competitor'
  const competitors = state.peers.filter((p) => p.role === 'competitor')
  const anyLive = state.live || competitors.some((p) => p.streamKind !== 'none')

  return (
    <div className="relative isolate grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <StageGlow live={anyLive} />
      <div className="flex min-w-0 flex-col gap-4">
        {isCompetitor ? (
          <>
            <FeedTile
              name={`${state.self.displayName} (you)`}
              screen={state.localScreen}
              camera={state.localCamera}
              live={state.live}
              micMuted={state.live && !state.micOn}
              local
              playbackMuted
              emptyLabel={state.goingLive ? 'Pick a screen or window to share…' : 'Press Go Live to share your screen and webcam.'}
            />
            <BroadcastControls
              state={state}
              onGoLive={() => void session.goLive()}
              onEnd={() => session.endLive()}
              onToggleMic={() => session.toggleMic()}
              onToggleCamera={() => session.toggleCamera()}
              onToggleScreen={() => void session.toggleScreen()}
              onQuality={(id) => session.setQuality(id)}
              onLeave={() => session.leave()}
            />
            {state.notice ? (
              <p role="status" className="rounded-lg border border-gold/40 bg-gold/10 px-3 py-2 text-sm text-gold">
                {state.notice}
              </p>
            ) : null}
            {competitors.map((p) => (
              <FeedTile
                key={p.peerId}
                name={`Opponent · ${p.displayName}`}
                screen={state.remotes[p.peerId]?.screen}
                camera={state.remotes[p.peerId]?.camera}
                live={p.streamKind !== 'none'}
                micMuted={p.muted}
                health={state.links[p.peerId]?.level}
                playbackMuted={playbackMuted[p.peerId] ?? true}
                onTogglePlayback={() => setPlaybackMuted((m) => ({ ...m, [p.peerId]: !(m[p.peerId] ?? true) }))}
                emptyLabel={`${p.displayName} hasn't gone live yet.`}
                className="max-w-md"
              />
            ))}
          </>
        ) : (
          <>
            <div className="grid gap-4 xl:grid-cols-2">
              {competitors.length === 0 ? (
                <FeedTile name="Waiting for players" live={false} playbackMuted emptyLabel="No competitors are broadcasting yet." />
              ) : (
                competitors.map((p) => (
                  <FeedTile
                    key={p.peerId}
                    name={p.displayName}
                    screen={state.remotes[p.peerId]?.screen}
                    camera={state.remotes[p.peerId]?.camera}
                    live={p.streamKind !== 'none'}
                    micMuted={p.muted}
                    health={state.links[p.peerId]?.level}
                    playbackMuted={!!playbackMuted[p.peerId]}
                    onTogglePlayback={() => togglePlayback(p.peerId)}
                    emptyLabel={`${p.displayName} hasn't gone live yet.`}
                  />
                ))
              )}
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => session.leave()}
                className="flex h-10 items-center gap-2 rounded-lg px-3 text-sm text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                <LogOut className="size-4" aria-hidden="true" />
                Stop watching
              </button>
            </div>
          </>
        )}
      </div>

      <aside className="flex flex-col gap-4" aria-label="Stream status">
        <ViewerCount count={state.viewerCount} />
        <HealthPanel state={state} nameFor={nameFor} />
        <ParticipantsList self={state.self} peers={state.peers} />
      </aside>
    </div>
  )
}
