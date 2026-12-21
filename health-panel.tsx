import { Eye, RadioTower } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { HealthLevel, LiveState } from '@/lib/live/live-session'

const LEVEL_STYLES: Record<HealthLevel, { dot: string; label: string }> = {
  good: { dot: 'bg-success', label: 'Good' },
  fair: { dot: 'bg-gold', label: 'Fair' },
  poor: { dot: 'bg-destructive', label: 'Poor' },
  connecting: { dot: 'bg-muted-foreground animate-pulse', label: 'Connecting' },
  down: { dot: 'bg-destructive animate-pulse', label: 'Interrupted' },
}

const SIGNALING_LABEL: Record<LiveState['signaling'], { level: HealthLevel; text: string }> = {
  idle: { level: 'connecting', text: 'Not connected' },
  connecting: { level: 'connecting', text: 'Connecting' },
  open: { level: 'good', text: 'Connected' },
  reconnecting: { level: 'fair', text: 'Reconnecting' },
  offline: { level: 'down', text: 'Offline' },
}

export function HealthDot({ level, className }: { level: HealthLevel; className?: string }) {
  return (
    <span className={cn('inline-block size-2 shrink-0 rounded-full', LEVEL_STYLES[level].dot, className)}>
      <span className="sr-only">Connection {LEVEL_STYLES[level].label.toLowerCase()}</span>
    </span>
  )
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col">
      <dt className="text-[11px] tracking-wider text-muted-foreground uppercase">{label}</dt>
      <dd className="font-display text-sm tabular-nums">{value}</dd>
    </div>
  )
}

export function ViewerCount({ count }: { count: number }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-border bg-secondary/60 px-4 py-3">
      <Eye className="size-5 text-accent" aria-hidden="true" />
      <p className="flex items-baseline gap-2" aria-live="polite">
        <span className="font-display text-2xl font-bold tabular-nums">{count}</span>
        <span className="text-sm text-muted-foreground">{count === 1 ? 'viewer' : 'viewers'} watching</span>
      </p>
    </div>
  )
}

export function HealthPanel({ state, nameFor }: { state: LiveState; nameFor: (peerId: string) => string }) {
  const signaling = SIGNALING_LABEL[state.signaling]
  const entries = Object.entries(state.links)

  return (
    <section aria-labelledby="health-heading" className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-5">
      <div className="flex items-center justify-between gap-2">
        <h2 id="health-heading" className="text-base font-semibold tracking-wide">
          Connection health
        </h2>
        <span className="flex items-center gap-2 text-xs text-muted-foreground">
          <RadioTower className="size-3.5" aria-hidden="true" />
          {state.turnConfigured ? 'STUN + TURN' : 'STUN only'}
        </span>
      </div>

      <div className="flex items-center justify-between rounded-lg bg-secondary/60 px-3 py-2 text-sm">
        <span>Signaling</span>
        <span className="flex items-center gap-2">
          <HealthDot level={signaling.level} />
          {signaling.text}
        </span>
      </div>

      {entries.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {state.self?.role === 'spectator'
            ? 'Waiting for a competitor to go live.'
            : 'Peer connections appear here as viewers and your opponent join.'}
        </p>
      ) : (
        <ul className="flex flex-col gap-3">
          {entries.map(([peerId, h]) => (
            <li key={peerId} className="flex flex-col gap-2 rounded-lg border border-border p-3">
              <div className="flex items-center justify-between gap-2 text-sm">
                <span className="truncate font-medium">{nameFor(peerId)}</span>
                <span className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground">
                  <HealthDot level={h.level} />
                  {LEVEL_STYLES[h.level].label}
                </span>
              </div>
              <dl className="grid grid-cols-3 gap-2">
                <Metric label="RTT" value={h.rttMs !== undefined ? `${h.rttMs}ms` : '–'} />
                <Metric label="Loss" value={h.lossPct !== undefined ? `${h.lossPct}%` : '–'} />
                {state.self?.role === 'competitor' && !h.resolution ? (
                  <Metric label="Up" value={h.kbpsOut !== undefined ? `${h.kbpsOut} kb/s` : '–'} />
                ) : (
                  <Metric label="Video" value={h.resolution ?? '–'} />
                )}
              </dl>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
