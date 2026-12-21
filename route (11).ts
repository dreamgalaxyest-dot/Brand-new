import { and, asc, eq, gt, lt, lte, or, sql } from 'drizzle-orm'
import { getDb, signalingMessages, streamPeers } from '@/lib/live/db'
import { authenticatePeer, freshPeerCondition, handleRouteError, jsonError, readMatchId, toPublicPeer } from '@/lib/live/peer-auth'
import type { PeersSnapshot, SignalEnvelope, SignalType } from '@/lib/live/types'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

const POLL_MS = 1_000
const STREAM_LIFETIME_MS = 50_000
const KEEPALIVE_MS = 15_000
const MESSAGE_TTL_SECONDS = 120

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

// Delivered over fetch() rather than EventSource so the peer secret travels in a header, not the URL.
export async function GET(request: Request, { params }: { params: Promise<{ matchId: string }> }) {
  const matchId = await readMatchId(params)
  if (!matchId) return jsonError('Invalid match', 400)

  let peerId: string
  try {
    const peer = await authenticatePeer(request, matchId)
    if (!peer) return jsonError('Unknown or expired peer', 401)
    peerId = peer.peerId
  } catch (error) {
    return handleRouteError(error)
  }

  const lastEventId = Number(request.headers.get('last-event-id'))
  let cursor = Number.isSafeInteger(lastEventId) && lastEventId > 0 ? lastEventId : 0
  const db = getDb()
  const encoder = new TextEncoder()

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (chunk: string) => controller.enqueue(encoder.encode(chunk))
      const startedAt = Date.now()
      let lastKeepalive = startedAt
      let lastPeersJson = ''

      send(`retry: 1000\n\n`)

      try {
        // Anything at or before the client's Last-Event-ID was delivered, plus anything abandoned.
        await db
          .delete(signalingMessages)
          .where(
            or(
              and(eq(signalingMessages.toPeer, peerId), lte(signalingMessages.id, cursor)),
              lt(signalingMessages.createdAt, sql`now() - make_interval(secs => ${MESSAGE_TTL_SECONDS})`),
            ),
          )

        while (!request.signal.aborted && Date.now() - startedAt < STREAM_LIFETIME_MS) {
          const [self] = await db
            .update(streamPeers)
            .set({ lastSeen: new Date() })
            .where(and(eq(streamPeers.peerId, peerId), eq(streamPeers.matchId, matchId)))
            .returning({ peerId: streamPeers.peerId })
          if (!self) {
            send(`event: evicted\ndata: {}\n\n`)
            break
          }

          const peerRows = await db
            .select()
            .from(streamPeers)
            .where(freshPeerCondition(matchId))
            .orderBy(asc(streamPeers.joinedAt))
          const peers = peerRows.map(toPublicPeer)
          const snapshot: PeersSnapshot = { peers, viewerCount: peers.filter((p) => p.role === 'spectator').length }
          const peersJson = JSON.stringify(snapshot)
          if (peersJson !== lastPeersJson) {
            send(`event: peers\ndata: ${peersJson}\n\n`)
            lastPeersJson = peersJson
          }

          const messages = await db
            .select()
            .from(signalingMessages)
            .where(
              and(
                eq(signalingMessages.matchId, matchId),
                eq(signalingMessages.toPeer, peerId),
                gt(signalingMessages.id, cursor),
              ),
            )
            .orderBy(asc(signalingMessages.id))
            .limit(100)

          for (const m of messages) {
            const envelope: SignalEnvelope = { id: m.id, from: m.fromPeer, type: m.type as SignalType, payload: m.payload }
            send(`id: ${m.id}\nevent: signal\ndata: ${JSON.stringify(envelope)}\n\n`)
            cursor = m.id
          }

          if (Date.now() - lastKeepalive > KEEPALIVE_MS) {
            send(`: keepalive\n\n`)
            lastKeepalive = Date.now()
          }

          await sleep(POLL_MS)
        }
      } catch (error) {
        if (!request.signal.aborted) {
          console.error('[live] events stream failed', error)
          send(`event: error\ndata: {"error":"Signaling stream failed"}\n\n`)
        }
      } finally {
        try {
          controller.close()
        } catch {}
      }
    },
  })

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  })
}
