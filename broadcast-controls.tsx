'use client'

import { LogOut, Mic, MicOff, MonitorUp, MonitorX, Video, VideoOff } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { LiveState } from '@/lib/live/live-session'
import { QUALITY_PRESETS, type QualityPreset } from '@/lib/live/types'

function ToggleButton({
  pressed,
  onClick,
  disabled,
  label,
  onIcon,
  offIcon,
}: {
  pressed: boolean
  onClick: () => void
  disabled?: boolean
  label: string
  onIcon: React.ReactNode
  offIcon: React.ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={pressed}
      aria-label={label}
      title={label}
      className={cn(
        'flex size-11 items-center justify-center rounded-lg border transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-40',
        pressed ? 'border-border bg-secondary text-foreground hover:bg-muted' : 'border-destructive/40 bg-destructive/15 text-destructive',
      )}
    >
      {pressed ? onIcon : offIcon}
    </button>
  )
}

export function GoLiveKey({
  live,
  busy,
  onGoLive,
  onEnd,
}: {
  live: boolean
  busy: boolean
  onGoLive: () => void
  onEnd: () => void
}) {
  return (
    <button
      type="button"
      onClick={live ? onEnd : onGoLive}
      disabled={busy}
      aria-pressed={live}
      className={cn(
        'group flex h-11 items-center gap-3 rounded-lg border-2 px-4 font-display text-sm font-bold tracking-[0.2em] uppercase transition-all focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none disabled:opacity-60',
        live
          ? 'border-destructive bg-destructive text-primary-foreground shadow-[0_0_24px_-4px] shadow-destructive'
          : 'border-destructive/60 bg-background text-foreground hover:border-destructive hover:bg-destructive/10',
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          'size-3 rounded-full border-2',
          live ? 'animate-pulse border-primary-foreground bg-primary-foreground' : 'border-destructive bg-destructive/30 group-hover:bg-destructive',
        )}
      />
      {busy ? 'Starting…' : live ? 'End stream' : 'Go live'}
    </button>
  )
}

function QualityPicker({ value, onChange }: { value: QualityPreset['id']; onChange: (id: QualityPreset['id']) => void }) {
  return (
    <fieldset className="flex flex-col gap-1">
      <legend className="sr-only">Stream quality</legend>
      <div className="flex rounded-lg border border-border bg-background p-1">
        {QUALITY_PRESETS.map((q) => (
          <label
            key={q.id}
            title={q.detail}
            className={cn(
              'flex cursor-pointer flex-col items-center rounded-md px-3 py-1 text-center transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring',
              value === q.id ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <input
              type="radio"
              name="stream-quality"
              value={q.id}
              checked={value === q.id}
              onChange={() => onChange(q.id)}
              className="sr-only"
            />
            <span className="text-xs font-semibold">{q.label}</span>
            <span className="text-[10px] leading-tight opacity-80">{q.detail}</span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}

export function BroadcastControls({
  state,
  onGoLive,
  onEnd,
  onToggleMic,
  onToggleCamera,
  onToggleScreen,
  onQuality,
  onLeave,
}: {
  state: LiveState
  onGoLive: () => void
  onEnd: () => void
  onToggleMic: () => void
  onToggleCamera: () => void
  onToggleScreen: () => void
  onQuality: (id: QualityPreset['id']) => void
  onLeave: () => void
}) {
  const hasMic = !!state.localCamera?.getAudioTracks().length
  const hasCamera = !!state.localCamera?.getVideoTracks().length

  return (
    <div
      role="toolbar"
      aria-label="Broadcast controls"
      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card p-3"
    >
      <div className="flex flex-wrap items-center gap-2">
        <GoLiveKey live={state.live} busy={state.goingLive} onGoLive={onGoLive} onEnd={onEnd} />
        <ToggleButton
          pressed={state.micOn}
          onClick={onToggleMic}
          disabled={state.live && !hasMic}
          label={state.micOn ? 'Mute microphone' : 'Unmute microphone'}
          onIcon={<Mic className="size-5" aria-hidden="true" />}
          offIcon={<MicOff className="size-5" aria-hidden="true" />}
        />
        <ToggleButton
          pressed={state.cameraOn}
          onClick={onToggleCamera}
          disabled={state.live && !hasCamera}
          label={state.cameraOn ? 'Turn webcam off' : 'Turn webcam on'}
          onIcon={<Video className="size-5" aria-hidden="true" />}
          offIcon={<VideoOff className="size-5" aria-hidden="true" />}
        />
        <ToggleButton
          pressed={state.screenOn}
          onClick={onToggleScreen}
          disabled={!state.live}
          label={state.screenOn ? 'Stop screen share' : 'Share screen'}
          onIcon={<MonitorUp className="size-5" aria-hidden="true" />}
          offIcon={<MonitorX className="size-5" aria-hidden="true" />}
        />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <QualityPicker value={state.quality} onChange={onQuality} />
        <button
          type="button"
          onClick={onLeave}
          className="flex h-11 items-center gap-2 rounded-lg px-3 text-sm text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          <LogOut className="size-4" aria-hidden="true" />
          Leave
        </button>
      </div>
    </div>
  )
}
