'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import useSWR from 'swr'
import { Bell, CheckCheck, Loader2 } from 'lucide-react'
import { cn } from '@/lib/utils'

type Item = { id: string; type: string; title: string; message: string; link: string | null; read: boolean; createdAt: string }
type Payload = { notifications: Item[]; unreadCount: number }

const FEED_KEY = '/api/notifications'
const STREAM_URL = '/api/notifications/stream'
const FALLBACK_POLL_MS = 15_000

async function fetcher(url: string): Promise<Payload> {
  const res = await fetch(url, { cache: 'no-store' })
  if (!res.ok) throw new Error('Could not load notifications')
  return res.json()
}

export function relativeTime(iso: string, now = Date.now()) {
  const seconds = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000))
  if (seconds < 45) return 'just now'
  const minutes = Math.round(seconds / 60)
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.round(hours / 24)
  if (days < 7) return `${days}d ago`
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

/**
 * Live notification bell. The server pushes every change from Firestore `onSnapshot` over Server-Sent Events;
 * polling only runs while that stream is down, so the badge never needs a page refresh.
 */
export function NotificationBell() {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [live, setLive] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const { data, error, mutate } = useSWR<Payload>(FEED_KEY, fetcher, {
    refreshInterval: live ? 0 : FALLBACK_POLL_MS,
    revalidateOnFocus: !live,
    shouldRetryOnError: false,
  })

  useEffect(() => {
    const source = new EventSource(STREAM_URL)
    source.addEventListener('snapshot', (event) => {
      setLive(true)
      void mutate(JSON.parse((event as MessageEvent<string>).data) as Payload, { revalidate: false })
    })
    source.addEventListener('error', () => setLive(false))
    return () => source.close()
  }, [mutate])

  const unread = data?.unreadCount ?? 0
  const items = data?.notifications ?? []
  const loading = !data && !error
  const close = useCallback(() => setOpen(false), [])

  useEffect(() => {
    if (!open) return
    function onPointer(event: PointerEvent) {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) close()
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') close()
    }
    document.addEventListener('pointerdown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [open, close])

  async function markRead(item: Item) {
    if (item.read) return
    await mutate(
      async (current) => {
        const res = await fetch(`/api/notifications/${item.id}/read`, { method: 'PATCH' })
        if (!res.ok) throw new Error('Could not mark as read')
        return current
      },
      {
        optimisticData: (current) => ({
          notifications: (current?.notifications ?? []).map((n) => (n.id === item.id ? { ...n, read: true } : n)),
          unreadCount: Math.max(0, (current?.unreadCount ?? 1) - 1),
        }),
        rollbackOnError: true,
        revalidate: !live,
      },
    ).catch(() => undefined)
  }

  async function markAll() {
    await mutate(
      async (current) => {
        const res = await fetch('/api/notifications/read-all', { method: 'PATCH' })
        if (!res.ok) throw new Error('Could not mark all as read')
        return current
      },
      {
        optimisticData: (current) => ({
          notifications: (current?.notifications ?? []).map((n) => ({ ...n, read: true })),
          unreadCount: 0,
        }),
        rollbackOnError: true,
        revalidate: !live,
      },
    ).catch(() => undefined)
  }

  async function onSelect(item: Item) {
    await markRead(item)
    if (item.link) {
      close()
      router.push(item.link)
    }
  }

  const badge = unread > 99 ? '99+' : String(unread)

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="dialog"
        aria-expanded={open}
        className="relative flex size-9 items-center justify-center rounded-lg border border-border hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
      >
        <Bell className="size-4" aria-hidden="true" />
        {unread > 0 ? (
          <span
            aria-hidden="true"
            className="absolute -top-1.5 -right-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[10px] leading-none font-bold text-accent-foreground"
          >
            {badge}
          </span>
        ) : null}
        <span className="sr-only">{unread > 0 ? `Notifications, ${unread} unread` : 'Notifications'}</span>
      </button>

      {open ? (
        <div
          role="dialog"
          aria-label="Notifications"
          className="fixed top-16 right-2 left-2 z-40 flex max-h-[70dvh] flex-col overflow-hidden rounded-xl border border-border bg-popover shadow-2xl sm:absolute sm:top-full sm:right-0 sm:left-auto sm:mt-2 sm:w-96"
        >
          <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
            <h2 className="font-display text-sm font-bold tracking-wide uppercase">Notifications</h2>
            <button
              type="button"
              onClick={markAll}
              disabled={unread === 0}
              className="flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-primary hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-40"
            >
              <CheckCheck className="size-3.5" aria-hidden="true" />
              Mark all as read
            </button>
          </div>
          {loading ? (
            <p role="status" className="flex items-center justify-center gap-2 px-4 py-10 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              Loading notifications…
            </p>
          ) : error && !data ? (
            <p role="alert" className="px-4 py-10 text-center text-sm text-destructive">
              Could not load notifications. Retrying…
            </p>
          ) : items.length ? (
            <ul className="flex-1 divide-y divide-border overflow-y-auto">
              {items.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => onSelect(item)}
                    className={cn(
                      'flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-muted focus-visible:bg-muted focus-visible:outline-none',
                      !item.read && 'bg-primary/5',
                    )}
                  >
                    <span
                      aria-hidden="true"
                      className={cn('mt-1.5 size-2 shrink-0 rounded-full', item.read ? 'bg-transparent' : 'bg-accent')}
                    />
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="flex items-baseline justify-between gap-3">
                        <span className={cn('truncate text-sm', item.read ? 'font-medium' : 'font-semibold')}>{item.title}</span>
                        <time dateTime={item.createdAt} className="shrink-0 text-xs text-muted-foreground">
                          {relativeTime(item.createdAt)}
                        </time>
                      </span>
                      <span className="line-clamp-2 text-xs text-muted-foreground">{item.message}</span>
                      {!item.read ? <span className="sr-only">Unread</span> : null}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-4 py-10 text-center text-sm text-muted-foreground">No notifications yet</p>
          )}
        </div>
      ) : null}
    </div>
  )
}
