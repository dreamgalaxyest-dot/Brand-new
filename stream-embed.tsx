'use client'

import { useEffect, useState, useSyncExternalStore } from 'react'
import { ExternalLink, Play, Volume2, VolumeX } from 'lucide-react'
import { PLATFORM_LABELS, buildEmbedUrl, isValidSource, parseStreamUrl, sourceHref, type StreamSource } from '@/lib/stream-embed'
import { cn } from '@/lib/utils'

const EMBEDDABLE = new Set(['twitch', 'youtube'])
const LOAD_TIMEOUT_MS = 12000

const noopSubscribe = () => () => {}
const readHostname = () => window.location.hostname

/** Resolves a pasted Twitch or YouTube link (or an already-parsed source) into a validated source. */
function resolveSource(url?: string | null, source?: StreamSource | null): StreamSource | null {
  if (source && isValidSource(source) && EMBEDDABLE.has(source.platform)) return source
  if (!url) return null
  const parsed = parseStreamUrl(url)
  if ('error' in parsed || !EMBEDDABLE.has(parsed.source.platform)) return null
  return parsed.source
}

/**
 * One player for Twitch channels/VODs and YouTube live/VOD links.
 * Autoplay always starts muted (browsers block unmuted autoplay); the toggle reloads the embed with sound on.
 */
export function StreamEmbed({
  url,
  source,
  title,
  autoplay = true,
  className,
}: {
  url?: string | null
  source?: StreamSource | null
  title: string
  autoplay?: boolean
  className?: string
}) {
  const parentHost = useSyncExternalStore(noopSubscribe, readHostname, () => '')
  const resolved = resolveSource(url, source)
  const [muted, setMuted] = useState(true)
  const [started, setStarted] = useState(autoplay)
  const [loaded, setLoaded] = useState(false)
  const [timedOut, setTimedOut] = useState(false)

  const key = resolved ? `${resolved.platform}:${resolved.kind}:${resolved.externalId}` : ''
  const src = resolved && parentHost ? buildEmbedUrl(resolved, parentHost, { autoplay: started, muted }) : null

  const resetKey = `${key}|${autoplay}`
  const [prevResetKey, setPrevResetKey] = useState(resetKey)
  if (prevResetKey !== resetKey) {
    setPrevResetKey(resetKey)
    setLoaded(false)
    setTimedOut(false)
    setMuted(true)
    setStarted(autoplay)
  }

  useEffect(() => {
    if (!src || loaded) return
    const timer = setTimeout(() => setTimedOut(true), LOAD_TIMEOUT_MS)
    return () => clearTimeout(timer)
  }, [src, loaded])

  const frame = 'relative aspect-video w-full overflow-hidden rounded-xl border border-border bg-black'

  if (!resolved) {
    return (
      <div className={cn(frame, className)}>
        <p className="absolute inset-0 flex items-center justify-center p-6 text-center text-sm text-muted-foreground">
          No playable Twitch or YouTube stream is attached to this match yet.
        </p>
      </div>
    )
  }

  const label = PLATFORM_LABELS[resolved.platform]
  const href = sourceHref(resolved)

  return (
    <div className={cn('flex flex-col gap-2', className)}>
      <div className={frame}>
        {src && started ? (
          <iframe
            key={`${key}:${muted}`}
            src={src}
            title={`${title} on ${label}`}
            allow="autoplay; fullscreen; picture-in-picture; encrypted-media"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
            loading="lazy"
            onLoad={() => setLoaded(true)}
            className="absolute inset-0 size-full"
          />
        ) : (
          <button
            type="button"
            onClick={() => setStarted(true)}
            className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            <Play className="size-8" aria-hidden="true" />
            Play {label} stream
          </button>
        )}
        {timedOut && !loaded ? (
          <div role="status" className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-3 bg-background/90 px-4 py-2 text-xs">
            <span className="text-muted-foreground">Player is slow to load or the stream is offline.</span>
            <a href={href} target="_blank" rel="noopener noreferrer" className="shrink-0 font-medium text-accent hover:underline">
              Open on {label}
            </a>
          </div>
        ) : null}
      </div>
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => {
            setStarted(true)
            setMuted((m) => !m)
          }}
          aria-pressed={!muted}
          className="flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs font-medium hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          {muted ? <VolumeX className="size-4" aria-hidden="true" /> : <Volume2 className="size-4" aria-hidden="true" />}
          {muted ? 'Unmute' : 'Mute'}
        </button>
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-1 text-xs font-medium text-accent hover:underline"
        >
          Open on {label}
          <ExternalLink className="size-3.5" aria-hidden="true" />
        </a>
      </div>
    </div>
  )
}
