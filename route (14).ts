import { and, count, eq, gt, sql } from 'drizzle-orm'
import { getDb, signalingMessages, streamPeers } from '@/lib/live/db'
import { authenticatePeer, freshPeerCondition, handleRouteError, jsonError, readMatchId } from '@/lib/live/peer-auth'
import type { SignalType } from '@/lib/live/types'

export const dynamic = 'force-dynamic'

const MAX_PAYLOAD_BYTES: Record<SignalType, number> = {
  offer: 32_000,
  answer: 32_000,
  ice: 2_000,
  meta: 2_000,
}
const RATE_WINDOW_SECONDS = 10
const RATE_LIMIT = 300

function isSignalType(value: unknown): value is SignalType {
  return typeof value === 'string' && value in MAX_PAYLOAD_BYTES
}

function isValidPayload(type: SignalType, payload: unknown) {
  if (!payload || typeof payload !== 'object') return false
  const p = payload as Record<string, unknown>
  if (type === 'offer' || type === 'answer') return p.type === type && typeof p.sdp === 'string'
  if (type === 'ice') return typeof p.candidate === 'string'
  return !!p.streams && typeof p.streams === 'object'
}

export async function POST(request: Request, { params }: { params: Promise<{ matchId: string }> }) {
  const matchId = await readMatchId(params)
  if (!matchId) return jsonError('Invalid match', 400)

  try {
    const sender = await authenticatePeer(request, matchId)
    if (!sender) return jsonError('Unknown or expired peer', 401)

    const raw = await request.text()
    if (raw.length > 40_000) return jsonError('Signal too large', 413)
    const body = (() => {
      try {
        return JSON.parse(raw) as { to?: unknown; type?: unknown; payload?: unknown }
      } catch {
        return null
      }
    })()

    const to = typeof body?.to === 'string' && /^[a-f0-9]{32}$/.test(body.to) ? body.to : null
    if (!to || to === sender.peerId) return jsonError('Invalid recipient', 400)
    if (!isSignalType(body?.type)) return jsonError('Invalid signal type', 400)
    const type = body.type
    if (!isValidPayload(type, body.payload)) return jsonError('Invalid signal payload', 400)
    if (JSON.stringify(body.payload).length > MAX_PAYLOAD_BYTES[type]) return jsonError('Signal too large', 413)

    const db = getDb()
    const [recipient] = await db
      .select({ role: streamPeers.role })
      .from(streamPeers)
      .where(and(eq(streamPeers.peerId, to), freshPeerCondition(matchId)))
      .limit(1)
    if (!recipient) return jsonError('Recipient is not in this match', 404)
    // Spectators only talk to broadcasters; they never connect to each other.
    if (sender.role !== 'competitor' && recipient.role !== 'competitor') return jsonError('Spectators cannot signal each other', 403)
    if (type === 'meta' && sender.role !== 'competitor') return jsonError('Only competitors describe streams', 403)

    const [{ recent }] = await db
      .select({ recent: count() })
      .from(signalingMessages)
      .where(
        and(
          eq(signalingMessages.fromPeer, sender.peerId),
          gt(signalingMessages.createdAt, sql`now() - make_interval(secs => ${RATE_WINDOW_SECONDS})`),
        ),
      )
    if (recent >= RATE_LIMIT) return jsonError('Too many signals', 429)

    const [row] = await db
      .insert(signalingMessages)
      .values({ matchId, fromPeer: sender.peerId, toPeer: to, type, payload: body.payload, createdAt: new Date() })
      .returning({ id: signalingMessages.id })

    return Response.json({ id: row.id }, { status: 201 })
  } catch (error) {
    return handleRouteError(error)
  }
}
