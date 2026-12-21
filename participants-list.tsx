import { MicOff, Monitor, Video } from 'lucide-react'
import type { PublicPeer } from '@/lib/live/types'

export function ParticipantsList({ self, peers }: { self?: PublicPeer; peers: PublicPeer[] }) {
  const everyone = self ? [self, ...peers] : peers
  const competitors = everyone.filter((p) => p.role === 'competitor')
  const spectators = everyone.filter((p) => p.role === 'spectator')

  return (
    <section aria-labelledby="participants-heading" className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-5">
      <h2 id="participants-heading" className="text-base font-semibold tracking-wide">
        In the room
      </h2>
      <div className="flex flex-col gap-2">
        <h3 className="font-display text-[11px] font-semibold tracking-[0.2em] text-muted-foreground uppercase">
          Competitors · {competitors.length}/2
        </h3>
        <ul className="flex flex-col gap-1">
          {competitors.map((p) => (
            <li key={p.peerId} className="flex items-center gap-2 text-sm">
              <span className="flex-1 truncate">
                {p.displayName}
                {p.peerId === self?.peerId ? <span className="text-muted-foreground"> (you)</span> : null}
              </span>
              {p.streamKind.includes('screen') ? <Monitor className="size-3.5 text-accent" aria-label="Sharing screen" /> : null}
              {p.streamKind.includes('camera') ? <Video className="size-3.5 text-accent" aria-label="Webcam on" /> : null}
              {p.muted ? <MicOff className="size-3.5 text-muted-foreground" aria-label="Muted" /> : null}
              {p.streamKind !== 'none' ? (
                <span className="font-display text-[10px] font-bold tracking-widest text-destructive">LIVE</span>
              ) : null}
            </li>
          ))}
          {competitors.length === 0 ? <li className="text-sm text-muted-foreground">No competitors yet</li> : null}
        </ul>
      </div>
      <div className="flex flex-col gap-2">
        <h3 className="font-display text-[11px] font-semibold tracking-[0.2em] text-muted-foreground uppercase">
          Spectators · {spectators.length}
        </h3>
        <p className="text-sm text-pretty text-muted-foreground">
          {spectators.length === 0
            ? 'No one watching yet.'
            : spectators
                .slice(0, 8)
                .map((p) => (p.peerId === self?.peerId ? `${p.displayName} (you)` : p.displayName))
                .join(', ') + (spectators.length > 8 ? ` and ${spectators.length - 8} more` : '')}
        </p>
      </div>
    </section>
  )
}
