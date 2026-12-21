'use client'

import { useActionState, useEffect, useRef, useState, useTransition } from 'react'
import Link from 'next/link'
import { ExternalLink, Loader2, Plus, Radio, Trash2 } from 'lucide-react'
import { addStreamAction, removeStreamAction, type ActionState } from '@/app/actions/firestore'
import { EmptyState } from '@/components/panel'
import { Button } from '@/components/ui/button'
import {
  PLATFORM_LABELS,
  STREAM_PLATFORMS,
  buildEmbedUrl,
  sourceHref,
  type StreamKind,
  type StreamPlatform,
} from '@/lib/stream-embed'
import { cn } from '@/lib/utils'

export type HubStream = {
  id: string
  ownerId: string
  ownerName: string
  title: string
  platform: StreamPlatform
  kind: StreamKind
  externalId: string
  eventId: string | null
}

const fieldClass =
  'w-full rounded-lg border border-input bg-secondary/60 px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none'

export function StreamPlayer({ stream, parentHost }: { stream: HubStream; parentHost: string }) {
  const src = buildEmbedUrl(stream, parentHost)
  return (
    <div className="flex flex-col gap-3">
      <div className="relative aspect-video w-full overflow-hidden rounded-xl border border-border bg-black">
        {src ? (
          <iframe
            key={stream.id}
            src={src}
            title={`${stream.title} on ${PLATFORM_LABELS[stream.platform]}`}
            allow="autoplay; fullscreen; picture-in-picture; encrypted-media"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
            loading="lazy"
            className="absolute inset-0 size-full"
          />
        ) : (
          <p className="absolute inset-0 flex items-center justify-center p-6 text-center text-sm text-muted-foreground">
            This stream source is invalid and cannot be embedded.
          </p>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate font-semibold">{stream.title}</p>
          <p className="text-xs text-muted-foreground">
            {PLATFORM_LABELS[stream.platform]} · shared by {stream.ownerName || 'a player'}
          </p>
        </div>
        <a
          href={sourceHref(stream)}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-1 text-sm font-medium text-accent hover:underline"
        >
          Open on {PLATFORM_LABELS[stream.platform]}
          <ExternalLink className="size-3.5" aria-hidden="true" />
        </a>
      </div>
    </div>
  )
}

function AddStreamForm({ events }: { events: { id: string; name: string }[] }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(addStreamAction, {})
  const formRef = useRef<HTMLFormElement>(null)

  useEffect(() => {
    if (state.ok) formRef.current?.reset()
  }, [state])

  return (
    <form ref={formRef} action={action} className="grid gap-3 sm:grid-cols-2">
      <label className="flex flex-col gap-1.5 sm:col-span-2">
        <span className="text-xs font-medium text-muted-foreground">Stream or video link</span>
        <input
          name="url"
          required
          maxLength={300}
          placeholder="twitch.tv/name, kick.com/name, youtube.com/watch?v=…, tiktok.com/@name/video/…"
          className={fieldClass}
        />
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="text-xs font-medium text-muted-foreground">Title (optional)</span>
        <input name="title" maxLength={80} className={fieldClass} />
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="text-xs font-medium text-muted-foreground">Event (optional)</span>
        <select name="eventId" defaultValue="" className={fieldClass}>
          <option value="">No event</option>
          {events.map((e) => (
            <option key={e.id} value={e.id}>
              {e.name}
            </option>
          ))}
        </select>
      </label>
      <div className="flex items-center justify-between gap-3 sm:col-span-2">
        <p role="status" className={cn('text-sm', state.error ? 'text-destructive' : 'text-success')}>
          {state.error ?? (state.ok ? 'Stream added' : '')}
        </p>
        <Button type="submit" disabled={pending} className="px-4">
          {pending ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Plus aria-hidden="true" />}
          Add stream
        </Button>
      </div>
    </form>
  )
}

export function StreamHub({
  streams,
  viewerId,
  events,
  parentHost,
  allowAdd = true,
}: {
  streams: HubStream[]
  viewerId: string | null
  events: { id: string; name: string }[]
  parentHost: string
  allowAdd?: boolean
}) {
  const [platform, setPlatform] = useState<StreamPlatform | 'all'>('all')
  const [activeId, setActiveId] = useState<string | null>(streams[0]?.id ?? null)
  const [removing, startRemove] = useTransition()
  const [removeError, setRemoveError] = useState<string | null>(null)

  const present = STREAM_PLATFORMS.filter((p) => streams.some((s) => s.platform === p))
  const visible = platform === 'all' ? streams : streams.filter((s) => s.platform === platform)
  const active = visible.find((s) => s.id === activeId) ?? visible[0] ?? null

  const remove = (id: string) => {
    setRemoveError(null)
    startRemove(async () => {
      const result = await removeStreamAction(id)
      if (result.error) setRemoveError(result.error)
    })
  }

  return (
    <div className="flex flex-col gap-6">
      {streams.length === 0 ? (
        <EmptyState
          icon={Radio}
          title="No streams yet"
          description={
            viewerId
              ? 'Add a Twitch, Kick, YouTube or TikTok link below and it will appear here for everyone.'
              : 'Sign in to share a Twitch, Kick, YouTube or TikTok stream with the community.'
          }
        >
          {!viewerId ? (
            <Link href="/sign-in" className="text-sm font-medium text-accent hover:underline">
              Sign in
            </Link>
          ) : null}
        </EmptyState>
      ) : (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="lg:col-span-2">{active ? <StreamPlayer stream={active} parentHost={parentHost} /> : null}</div>
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by platform">
              {(['all', ...present] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  aria-pressed={platform === p}
                  onClick={() => setPlatform(p)}
                  className={cn(
                    'rounded-full border border-border px-3 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted',
                    platform === p && 'border-primary/50 bg-primary/15 text-foreground',
                  )}
                >
                  {p === 'all' ? 'All' : PLATFORM_LABELS[p]}
                </button>
              ))}
            </div>
            <ul className="flex max-h-80 flex-col gap-2 overflow-y-auto pr-1">
              {visible.map((s) => (
                <li key={s.id} className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveId(s.id)}
                    aria-current={active?.id === s.id}
                    className={cn(
                      'flex min-w-0 flex-1 flex-col rounded-lg border border-border bg-secondary/40 px-3 py-2 text-left text-sm transition-colors hover:bg-secondary',
                      active?.id === s.id && 'border-primary bg-primary/10',
                    )}
                  >
                    <span className="truncate font-medium">{s.title}</span>
                    <span className="truncate text-xs text-muted-foreground">
                      {PLATFORM_LABELS[s.platform]} · {s.ownerName || 'player'}
                    </span>
                  </button>
                  {viewerId && s.ownerId === viewerId ? (
                    <button
                      type="button"
                      onClick={() => remove(s.id)}
                      disabled={removing}
                      className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-border text-muted-foreground hover:bg-destructive/15 hover:text-destructive disabled:opacity-50"
                    >
                      <Trash2 className="size-4" aria-hidden="true" />
                      <span className="sr-only">Remove {s.title}</span>
                    </button>
                  ) : null}
                </li>
              ))}
            </ul>
            {removeError ? (
              <p role="alert" className="text-sm text-destructive">
                {removeError}
              </p>
            ) : null}
          </div>
        </div>
      )}

      {allowAdd && viewerId ? <AddStreamForm events={events} /> : null}
      {allowAdd && !viewerId && streams.length > 0 ? (
        <p className="text-sm text-muted-foreground">
          <Link href="/sign-in" className="font-medium text-accent hover:underline">
            Sign in
          </Link>{' '}
          to add your own stream.
        </p>
      ) : null}
    </div>
  )
}
