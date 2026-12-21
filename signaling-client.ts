import {
  SECRET_HEADER,
  type JoinResponse,
  type PeerRole,
  type PeersSnapshot,
  type PublicPeer,
  type SignalEnvelope,
  type SignalType,
  type StreamKind,
} from './types'

export class SignalingError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message)
  }
}

async function request<T>(url: string, init: RequestInit): Promise<T> {
  const res = await fetch(url, { ...init, cache: 'no-store' })
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { error?: string } | null
    throw new SignalingError(body?.error ?? `Request failed (${res.status})`, res.status)
  }
  return (res.status === 204 ? null : await res.json()) as T
}

const base = (matchId: string) => `/api/live/${encodeURIComponent(matchId)}`

export function fetchIceServers() {
  return request<{ iceServers: RTCIceServer[]; turn: boolean }>('/api/live/ice', { method: 'GET' })
}

export function joinMatch(matchId: string, role: PeerRole, displayName: string) {
  return request<JoinResponse>(`${base(matchId)}/peers`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ role, displayName }),
  })
}

export function updatePeer(matchId: string, secret: string, update: { muted?: boolean; streamKind?: StreamKind }) {
  return request<{ self: PublicPeer }>(`${base(matchId)}/peers`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', [SECRET_HEADER]: secret },
    body: JSON.stringify(update),
  })
}

export function leaveMatch(matchId: string, secret: string) {
  return fetch(`${base(matchId)}/peers`, {
    method: 'DELETE',
    headers: { [SECRET_HEADER]: secret },
    keepalive: true,
  }).catch(() => undefined)
}

export function sendSignal(matchId: string, secret: string, to: string, type: SignalType, payload: unknown) {
  return request<{ id: number }>(`${base(matchId)}/signal`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', [SECRET_HEADER]: secret },
    body: JSON.stringify({ to, type, payload }),
  })
}

export type SignalingStatus = 'connecting' | 'open' | 'reconnecting' | 'offline'

type EventHandlers = {
  onPeers: (snapshot: PeersSnapshot) => void
  onSignal: (signal: SignalEnvelope) => void
  onStatus: (status: SignalingStatus) => void
  onEvicted: () => void
}

/**
 * Reads the SSE stream with fetch so the peer secret can be sent as a header. The server closes each
 * stream after ~50s (serverless limit); we reconnect with Last-Event-ID so no signal is lost.
 */
export function subscribeToEvents(matchId: string, secret: string, handlers: EventHandlers) {
  const controller = new AbortController()
  let lastEventId = ''
  let failures = 0

  async function connectOnce() {
    const res = await fetch(`${base(matchId)}/events`, {
      headers: { [SECRET_HEADER]: secret, Accept: 'text/event-stream', ...(lastEventId ? { 'Last-Event-ID': lastEventId } : {}) },
      signal: controller.signal,
      cache: 'no-store',
    })
    if (res.status === 401) {
      handlers.onEvicted()
      return 'stop' as const
    }
    if (!res.ok || !res.body) throw new SignalingError('Signaling stream unavailable', res.status)

    handlers.onStatus('open')
    failures = 0
    const reader = res.body.pipeThrough(new TextDecoderStream()).getReader()
    let buffer = ''

    while (true) {
      const { value, done } = await reader.read()
      if (done) return 'reconnect' as const
      buffer += value
      let boundary = buffer.indexOf('\n\n')
      while (boundary !== -1) {
        const block = buffer.slice(0, boundary)
        buffer = buffer.slice(boundary + 2)
        boundary = buffer.indexOf('\n\n')

        let event = 'message'
        let data = ''
        for (const line of block.split('\n')) {
          if (line.startsWith('event: ')) event = line.slice(7)
          else if (line.startsWith('data: ')) data += line.slice(6)
          else if (line.startsWith('id: ')) lastEventId = line.slice(4)
        }
        if (!data) continue
        if (event === 'peers') handlers.onPeers(JSON.parse(data))
        else if (event === 'signal') handlers.onSignal(JSON.parse(data))
        else if (event === 'evicted') {
          handlers.onEvicted()
          return 'stop' as const
        }
      }
    }
  }

  ;(async () => {
    handlers.onStatus('connecting')
    while (!controller.signal.aborted) {
      try {
        const result = await connectOnce()
        if (result === 'stop') break
        handlers.onStatus('reconnecting')
      } catch {
        if (controller.signal.aborted) break
        failures += 1
        handlers.onStatus(failures >= 3 ? 'offline' : 'reconnecting')
        await new Promise((r) => setTimeout(r, Math.min(10_000, 500 * 2 ** failures)))
      }
    }
  })()

  return () => controller.abort()
}
