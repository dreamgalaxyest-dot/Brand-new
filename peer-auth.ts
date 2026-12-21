import 'server-only'
import { createHash, randomBytes } from 'node:crypto'
import { and, eq, gt, sql } from 'drizzle-orm'
import { getDb, SignalingUnavailableError, streamPeers } from './db'
import { MATCH_ID_PATTERN, PEER_STALE_SECONDS, SECRET_HEADER, type PublicPeer } from './types'

/**
 * Each peer holds a random secret; its public peerId is a hash of that secret. Other peers only ever
 * see the peerId, so knowing it is not enough to send signals or heartbeats on someone's behalf.
 */
export function createPeerCredentials() {
  const secret = randomBytes(32).toString('base64url')
  return { secret, peerId: peerIdFromSecret(secret) }
}

export function peerIdFromSecret(secret: string) {
  return createHash('sha256').update(secret).digest('hex').slice(0, 32)
}

export function freshPeerCondition(matchId: string) {
  return and(
    eq(streamPeers.matchId, matchId),
    gt(streamPeers.lastSeen, sql`now() - make_interval(secs => ${PEER_STALE_SECONDS})`),
  )
}

export async function authenticatePeer(request: Request, matchId: string) {
  const secret = request.headers.get(SECRET_HEADER)
  if (!secret || secret.length > 128) return null
  const peerId = peerIdFromSecret(secret)
  const [peer] = await getDb()
    .select()
    .from(streamPeers)
    .where(and(eq(streamPeers.peerId, peerId), freshPeerCondition(matchId)))
    .limit(1)
  return peer ?? null
}

export function toPublicPeer(row: typeof streamPeers.$inferSelect): PublicPeer {
  return {
    peerId: row.peerId,
    displayName: row.displayName,
    role: row.role === 'competitor' ? 'competitor' : 'spectator',
    streamKind: (['camera', 'screen', 'screen+camera'] as const).find((k) => k === row.streamKind) ?? 'none',
    muted: row.muted,
  }
}

export async function readMatchId(params: Promise<{ matchId: string }>) {
  const { matchId } = await params
  return MATCH_ID_PATTERN.test(matchId) ? matchId : null
}

export function jsonError(message: string, status: number) {
  return Response.json({ error: message }, { status })
}

export function handleRouteError(error: unknown) {
  if (error instanceof SignalingUnavailableError) return jsonError('Signaling is offline', 503)
  console.error('[live] signaling route failed', error)
  return jsonError('Signaling request failed', 500)
}
