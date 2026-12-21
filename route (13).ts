import { and, asc, eq, lt, or, sql } from 'drizzle-orm'
import { getDb, signalingMessages, streamPeers } from '@/lib/live/db'
import {
  authenticatePeer,
  createPeerCredentials,
  freshPeerCondition,
  handleRouteError,
  jsonError,
  readMatchId,
  toPublicPeer,
} from '@/lib/live/peer-auth'
import { getLiveUser } from '@/lib/live/session-user'
import { MAX_COMPETITORS, MAX_SPECTATORS, PEER_STALE_SECONDS, type JoinResponse, type StreamKind } from '@/lib/live/types'

export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ matchId: string }> }

const STREAM_KINDS: StreamKind[] = ['none', 'camera', 'screen', 'screen+camera']

async function listPeers(matchId: string) {
  const rows = await getDb()
    .select()
    .from(streamPeers)
    .where(freshPeerCondition(matchId))
    .orderBy(asc(streamPeers.joinedAt))
  return rows.map(toPublicPeer)
}

export async function GET(_request: Request, { params }: Ctx) {
  const matchId = await readMatchId(params)
  if (!matchId) return jsonError('Invalid match', 400)
  try {
    const peers = await listPeers(matchId)
    return Response.json({ peers, viewerCount: peers.filter((p) => p.role === 'spectator').length })
  } catch (error) {
    return handleRouteError(error)
  }
}

export async function POST(request: Request, { params }: Ctx) {
  const matchId = await readMatchId(params)
  if (!matchId) return jsonError('Invalid match', 400)

  const body = (await request.json().catch(() => null)) as { role?: unknown; displayName?: unknown } | null
  const role = body?.role === 'competitor' ? 'competitor' : body?.role === 'spectator' ? 'spectator' : null
  const displayName = typeof body?.displayName === 'string' ? body.displayName.trim() : ''
  if (!role) return jsonError('Role must be competitor or spectator', 400)
  if (displayName.length < 1 || displayName.length > 32) return jsonError('Display name must be 1-32 characters', 400)

  const user = role === 'competitor' ? await getLiveUser(request.headers) : null
  if (role === 'competitor' && !user) return jsonError('Sign in to go live as a competitor', 401)

  try {
    const db = getDb()
    if (user) {
      // One competitor seat per account: rejoining (e.g. from a new tab) replaces the previous seat.
      await db
        .delete(streamPeers)
        .where(
          and(eq(streamPeers.matchId, matchId), eq(streamPeers.userId, user.id), eq(streamPeers.role, 'competitor')),
        )
    }
    await db
      .delete(streamPeers)
      .where(
        and(
          eq(streamPeers.matchId, matchId),
          lt(streamPeers.lastSeen, sql`now() - make_interval(secs => ${PEER_STALE_SECONDS})`),
        ),
      )

    const existing = await listPeers(matchId)
    const sameRole = existing.filter((p) => p.role === role).length
    if (role === 'competitor' && sameRole >= MAX_COMPETITORS) return jsonError('Both competitor slots are live', 409)
    if (role === 'spectator' && sameRole >= MAX_SPECTATORS) return jsonError('This stream is at viewer capacity', 409)

    const { peerId, secret } = createPeerCredentials()
    const now = new Date()
    const [row] = await db
      .insert(streamPeers)
      .values({
        peerId,
        matchId,
        userId: user?.id ?? null,
        displayName,
        role,
        streamKind: 'none',
        muted: false,
        joinedAt: now,
        lastSeen: now,
      })
      .returning()

    const response: JoinResponse = { self: toPublicPeer(row), secret, peers: existing }
    return Response.json(response, { status: 201 })
  } catch (error) {
    return handleRouteError(error)
  }
}

export async function PATCH(request: Request, { params }: Ctx) {
  const matchId = await readMatchId(params)
  if (!matchId) return jsonError('Invalid match', 400)

  try {
    const peer = await authenticatePeer(request, matchId)
    if (!peer) return jsonError('Unknown or expired peer', 401)

    const body = (await request.json().catch(() => null)) as { muted?: unknown; streamKind?: unknown } | null
    const update: { muted?: boolean; streamKind?: StreamKind; lastSeen: Date } = { lastSeen: new Date() }
    if (typeof body?.muted === 'boolean') update.muted = body.muted
    if (typeof body?.streamKind === 'string') {
      const kind = STREAM_KINDS.find((k) => k === body.streamKind)
      if (!kind) return jsonError('Invalid stream kind', 400)
      if (kind !== 'none') {
        if (peer.role !== 'competitor' || !peer.userId) return jsonError('Only competitors can broadcast', 403)
        const user = await getLiveUser(request.headers)
        if (user?.id !== peer.userId) return jsonError('Sign in to go live as a competitor', 401)
      }
      update.streamKind = kind
    }

    const [row] = await getDb().update(streamPeers).set(update).where(eq(streamPeers.peerId, peer.peerId)).returning()
    return Response.json({ self: toPublicPeer(row) })
  } catch (error) {
    return handleRouteError(error)
  }
}

export async function DELETE(request: Request, { params }: Ctx) {
  const matchId = await readMatchId(params)
  if (!matchId) return jsonError('Invalid match', 400)

  try {
    const peer = await authenticatePeer(request, matchId)
    if (!peer) return new Response(null, { status: 204 })
    const db = getDb()
    await db.delete(streamPeers).where(eq(streamPeers.peerId, peer.peerId))
    await db
      .delete(signalingMessages)
      .where(
        and(
          eq(signalingMessages.matchId, matchId),
          or(eq(signalingMessages.toPeer, peer.peerId), eq(signalingMessages.fromPeer, peer.peerId)),
        ),
      )
    return new Response(null, { status: 204 })
  } catch (error) {
    return handleRouteError(error)
  }
}
