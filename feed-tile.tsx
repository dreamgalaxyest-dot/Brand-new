'use client'

import { MicOff, MonitorOff, Volume2, VolumeX } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { HealthLevel } from '@/lib/live/live-session'
import { HealthDot } from './health-panel'
import { VideoSurface } from './video-surface'

export function FeedTile({
  name,
  screen,
  camera,
  live,
  micMuted,
  health,
  local,
  playbackMuted,
  onTogglePlayback,
  emptyLabel,
  className,
}: {
  name: string
  screen?: MediaStream
  camera?: MediaStream
  live: boolean
  micMuted?: boolean
  health?: HealthLevel
  local?: boolean
  playbackMuted: boolean
  onTogglePlayback?: () => void
  emptyLabel: string
  className?: string
}) {
  const main = screen ?? camera
  const pip = screen ? camera : undefined
  const hasVideo = !!main?.getVideoTracks().length

  return (
    <figure
      className={cn(
        'relative aspect-video overflow-hidden rounded-xl border-2 bg-background transition-colors',
        live ? 'border-destructive shadow-[0_0_32px_-10px] shadow-destructive' : 'border-border',
        className,
      )}
    >
      {hasVideo ? (
        <VideoSurface
          stream={main}
          muted={local || playbackMuted}
          mirrored={local && !screen}
          label={`${name} ${screen ? 'screen' : 'webcam'}`}
          onAutoplayBlocked={onTogglePlayback}
        />
      ) : (
        <div className="flex size-full flex-col items-center justify-center gap-2 text-muted-foreground">
          <MonitorOff className="size-6" aria-hidden="true" />
          <p className="text-sm text-pretty">{emptyLabel}</p>
        </div>
      )}

      {pip?.getVideoTracks().length ? (
        <div className="absolute right-3 bottom-3 aspect-video w-1/4 min-w-24 overflow-hidden rounded-lg border border-border shadow-lg">
          <VideoSurface stream={pip} muted mirrored={local} label={`${name} webcam`} className="object-cover" />
        </div>
      ) : null}

      <figcaption className="absolute top-3 left-3 flex items-center gap-2 rounded-md bg-background/80 px-2 py-1 text-xs font-medium backdrop-blur">
        {health ? <HealthDot level={health} /> : null}
        <span className="max-w-40 truncate">{name}</span>
        {live ? <span className="font-display font-bold tracking-widest text-destructive">LIVE</span> : null}
        {micMuted ? <MicOff className="size-3.5 text-muted-foreground" aria-label="Microphone muted" /> : null}
      </figcaption>

      {!local && onTogglePlayback && hasVideo ? (
        <button
          type="button"
          onClick={onTogglePlayback}
          aria-pressed={playbackMuted}
          aria-label={playbackMuted ? `Unmute ${name}` : `Mute ${name}`}
          className="absolute top-3 right-3 flex size-8 items-center justify-center rounded-md bg-background/80 text-foreground backdrop-blur transition-colors hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          {playbackMuted ? <VolumeX className="size-4" aria-hidden="true" /> : <Volume2 className="size-4" aria-hidden="true" />}
        </button>
      ) : null}
    </figure>
  )
}
