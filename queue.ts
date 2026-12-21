import 'server-only'
import { firestore, isFirebaseConfigured } from '@/lib/firebase'
import { assertNotLocked } from '@/lib/account-lock'
import { assertIdentityVerified } from '@/lib/identity'
import { createNotifications } from '@/lib/notifications'
import { getOrCreateProfile } from '@/lib/profiles'
import { HttpError, type SessionUser } from '@/lib/session'

export const QUEUE_MODES = ['team', 'duel'] as const
export type QueueMode = (typeof QUEUE_MODES)[number]

export type LobbyFormat = 'team' | '1v1' | 'koth'
export type MemberState = 'invited' | 'pending' | 'admitted'
export type LobbyMember = { id: string; name: string; side: 'A' | 'B' | null; state: MemberState }
export type LobbyStream = { platform: 'twitch' | 'youtube'; externalId: string; kind: 'channel' | 'video'; url: string }
export type ResultStatus = 'none' | 'submitted' | 'verified' | 'rejected'

/** Queue entries older than this are treated as abandoned. */
const STALE_MS = 15 * 60 * 1000
/** A searching player counts as online only while their open page keeps sending heartbeats. */
const ONLINE_MS = 45 * 1000

export type AutoMatchStatus = 'matched' | 'live' | 'stopped' | 'complete' | 'cancelled'
/** Statuses in which a player is still tied to an auto-match and cannot be booked into another. */
export const ACTIVE_AUTO_STATUSES: readonly AutoMatchStatus[] = ['matched', 'live']

export type QueueSnapshot = {
  counts: Record<QueueMode, number>
  mine: { mode: QueueMode; region: string; joinedAt: string } | null
  matchId: string | null
}

const EMPTY: QueueSnapshot = { counts: { team: 0, duel: 0 }, mine: null, matchId: null }

/**
 * Firestore collections:
 * - `queue/{userId}`: one live entry per searching player (mode, region, joinedAt, lastSeen heartbeat)
 * - `playerState/{userId}`: pointer to the auto-match the player is currently booked into
 * - `autoMatches/{id}`: the paired match document
 */
const db = () => firestore()

function isActive(status: unknown): boolean {
  return ACTIVE_AUTO_STATUSES.includes(status as AutoMatchStatus)
}

/** The match the player is still tied to, or null. Clears pointers whose match has ended or vanished. */
async function currentMatchId(userId: string): Promise<string | null> {
  const state = await db().collection('playerState').doc(userId).get()
  const matchId = state.data()?.matchId
  if (typeof matchId !== 'string') return null
  const match = await db().collection('autoMatches').doc(matchId).get()
  if (match.exists && isActive(match.data()?.status)) return matchId
  await state.ref.delete().catch(() => undefined)
  return null
}

/** `touch` refreshes the caller's online heartbeat; only the polling endpoint sets it. */
export async function getQueueSnapshot(userId?: string, touch = false): Promise<QueueSnapshot> {
  if (!isFirebaseConfigured()) return EMPTY
  try {
    const cutoff = new Date(Date.now() - STALE_MS)
    const snap = await db().collection('queue').where('joinedAt', '>', cutoff).limit(500).get()
    const counts = { team: 0, duel: 0 }
    let mine: QueueSnapshot['mine'] = null
    for (const doc of snap.docs) {
      const d = doc.data()
      const mode: QueueMode | null = d.mode === 'solo' ? 'team' : QUEUE_MODES.includes(d.mode) ? d.mode : null
      if (!mode) continue
      counts[mode] += 1
      if (userId && doc.id === userId) {
        mine = { mode, region: String(d.region ?? ''), joinedAt: d.joinedAt.toDate().toISOString() }
        if (touch) await doc.ref.update({ lastSeen: new Date() }).catch(() => undefined)
      }
    }
    const matchId = userId ? await currentMatchId(userId) : null
    return { counts, mine, matchId }
  } catch (error) {
    console.error('[queue] snapshot failed', error)
    return EMPTY
  }
}

export type JoinResult = { matched: boolean; matchId: string | null }

/**
 * Joins the queue, or pairs immediately with the longest-waiting eligible opponent. Everything happens in one
 * transaction: both players' queue and booking documents are read, then written together, so two simultaneous
 * searches can never put the same player into two matches.
 */
export async function joinQueue(user: SessionUser, mode: string): Promise<JoinResult> {
  if (!isFirebaseConfigured()) throw new HttpError(503, 'Firestore is not configured yet.')
  if (!(QUEUE_MODES as readonly string[]).includes(mode)) throw new HttpError(400, 'Choose a valid queue.')
  await assertNotLocked(user.id)
  await assertIdentityVerified(user.id)

  // The player's own hometown (set on their profile) replaces the old fixed region list.
  const profile = await getOrCreateProfile(user).catch(() => null)
  const region = [profile?.city, profile?.state].filter(Boolean).join(', ') || 'Hometown not set'

  const firestoreDb = db()
  const queue = firestoreDb.collection('queue')
  const myState = firestoreDb.collection('playerState').doc(user.id)
  const candidateQuery = queue.where('mode', '==', mode).limit(50)
  const onlineSince = Date.now() - ONLINE_MS

  const result = await firestoreDb.runTransaction(async (tx) => {
    const [stateSnap, candidates] = await Promise.all([tx.get(myState), tx.get(candidateQuery)])

    const myMatchId = stateSnap.data()?.matchId
    if (typeof myMatchId === 'string') {
      const mySnap = await tx.get(firestoreDb.collection('autoMatches').doc(myMatchId))
      if (mySnap.exists && isActive(mySnap.data()?.status)) throw new HttpError(409, 'You are already in a match.')
    }

    const online = candidates.docs
      .filter((doc) => {
        const seen = doc.data().lastSeen?.toDate?.().getTime() ?? 0
        return doc.id !== user.id && seen > onlineSince
      })
      .sort((a, b) => {
        const homeA = a.data().region === region ? 0 : 1
        const homeB = b.data().region === region ? 0 : 1
        return homeA - homeB || a.data().joinedAt.toMillis() - b.data().joinedAt.toMillis()
      })

    // A candidate must not already be booked: their pointer and its match are re-read inside the transaction.
    let opponent: FirebaseFirestore.QueryDocumentSnapshot | null = null
    for (const doc of online) {
      const state = await tx.get(firestoreDb.collection('playerState').doc(doc.id))
      const theirMatchId = state.data()?.matchId
      if (typeof theirMatchId === 'string') {
        const theirs = await tx.get(firestoreDb.collection('autoMatches').doc(theirMatchId))
        if (theirs.exists && isActive(theirs.data()?.status)) continue
      }
      opponent = doc
      break
    }

    if (!opponent) {
      const now = new Date()
      tx.set(queue.doc(user.id), { userId: user.id, tag: user.name, mode, region, joinedAt: now, lastSeen: now })
      return { matched: false, matchId: null, opponent: null as null | { id: string; name: string } }
    }

    const opponentData = opponent.data()
    const matchRef = firestoreDb.collection('autoMatches').doc()
    const now = new Date()
    tx.create(matchRef, {
      mode,
      region,
      status: 'matched' satisfies AutoMatchStatus,
      // The player who was waiting hosts the setup lobby; the joiner is invited and picks a side.
      hostId: opponent.id,
      format: mode === 'team' ? 'team' : '1v1',
      game: '',
      notForFame: false,
      open: false,
      stream: null,
      resultStatus: 'none',
      members: [
        { id: opponent.id, name: String(opponentData.tag ?? 'Player'), side: 'A', state: 'admitted' },
        { id: user.id, name: user.name, side: null, state: 'invited' },
      ],
      players: [
        { id: opponent.id, name: String(opponentData.tag ?? 'Player') },
        { id: user.id, name: user.name },
      ],
      playerIds: [opponent.id, user.id],
      createdAt: now,
    })
    tx.delete(opponent.ref)
    tx.delete(queue.doc(user.id))
    tx.set(myState, { matchId: matchRef.id, updatedAt: now })
    tx.set(firestoreDb.collection('playerState').doc(opponent.id), { matchId: matchRef.id, updatedAt: now })
    return { matched: true, matchId: matchRef.id, opponent: { id: opponent.id, name: String(opponentData.tag ?? 'Player') } }
  })

  if (result.matched && result.opponent) {
    const link = `/matchmaking/lobby/${result.matchId}`
    await createNotifications([
      { userId: user.id, type: 'auto_match', title: 'Match found', message: `You are paired with ${result.opponent.name}. Head to the lobby.`, link },
      { userId: result.opponent.id, type: 'auto_match', title: 'Match found', message: `You are paired with ${user.name}. Head to the lobby.`, link },
    ])
  }
  return { matched: result.matched, matchId: result.matchId }
}

export async function leaveQueue(user: SessionUser): Promise<void> {
  if (!isFirebaseConfigured()) return
  await db().collection('queue').doc(user.id).delete()
}

export type AutoMatch = {
  id: string
  mode: QueueMode
  region: string
  status: AutoMatchStatus
  players: { id: string; name: string }[]
  createdAt: string
  hostId: string
  format: LobbyFormat
  game: string
  notForFame: boolean
  /** Open lobbies (Go Live) accept join requests from anyone; paired lobbies only from invited players. */
  open: boolean
  stream: LobbyStream | null
  members: LobbyMember[]
  resultStatus: ResultStatus
  winnerSide: 'A' | 'B' | null
}

export function autoMatchFromDoc(id: string, d: FirebaseFirestore.DocumentData): AutoMatch {
  const statuses: AutoMatchStatus[] = ['matched', 'live', 'stopped', 'complete', 'cancelled']
  const players: AutoMatch['players'] = Array.isArray(d.players)
    ? d.players.map((p: { id: string; name?: string }) => ({ id: String(p.id), name: String(p.name ?? '') }))
    : []
  const members: LobbyMember[] = Array.isArray(d.members)
    ? d.members.map((m: Partial<LobbyMember>) => ({
        id: String(m.id),
        name: String(m.name ?? ''),
        side: m.side === 'A' || m.side === 'B' ? m.side : null,
        state: m.state === 'pending' || m.state === 'invited' ? m.state : 'admitted',
      }))
    : players.map((p, i) => ({ ...p, side: i === 0 ? ('A' as const) : ('B' as const), state: 'admitted' as const }))
  const formats: LobbyFormat[] = ['team', '1v1', 'koth']
  const results: ResultStatus[] = ['none', 'submitted', 'verified', 'rejected']
  const stream = d.stream && typeof d.stream.url === 'string' ? (d.stream as LobbyStream) : null
  return {
    id,
    mode: d.mode === 'solo' || d.mode === 'team' ? 'team' : 'duel',
    region: String(d.region ?? ''),
    status: statuses.includes(d.status) ? d.status : 'matched',
    players,
    createdAt: d.createdAt?.toDate?.().toISOString() ?? '',
    hostId: String(d.hostId ?? players[0]?.id ?? ''),
    format: formats.includes(d.format) ? d.format : d.mode === 'solo' || d.mode === 'team' ? 'team' : '1v1',
    game: String(d.game ?? ''),
    notForFame: d.notForFame === true,
    open: d.open === true,
    stream,
    members,
    resultStatus: results.includes(d.resultStatus) ? d.resultStatus : 'none',
    winnerSide: d.winnerSide === 'A' || d.winnerSide === 'B' ? d.winnerSide : null,
  }
}

/** Members (including pending/invited) may open the lobby; open Go Live lobbies are visible to any signed-in player. */
export async function getAutoMatchFor(userId: string, matchId: string): Promise<AutoMatch | null> {
  if (!isFirebaseConfigured() || !/^[A-Za-z0-9]{1,64}$/.test(matchId)) return null
  const snap = await db().collection('autoMatches').doc(matchId).get()
  if (!snap.exists) return null
  const match = autoMatchFromDoc(snap.id, snap.data() ?? {})
  const isMember = match.members.some((m) => m.id === userId) || match.players.some((p) => p.id === userId)
  return isMember || (match.open && match.status === 'matched') ? match : null
}

/** Pushes the player's booking the instant a pairing is written (Firestore `onSnapshot`). */
export function subscribeBooking(userId: string, onChange: (matchId: string | null) => void, onError: (e: Error) => void): () => void {
  return db()
    .collection('playerState')
    .doc(userId)
    .onSnapshot((snap) => {
      const matchId = snap.data()?.matchId
      onChange(typeof matchId === 'string' ? matchId : null)
    }, onError)
}

/** Pushes lobby status changes (admin start, stop, delete) to the players inside. */
export function subscribeAutoMatch(matchId: string, onChange: (match: AutoMatch | null) => void, onError: (e: Error) => void): () => void {
  return db()
    .collection('autoMatches')
    .doc(matchId)
    .onSnapshot((snap) => onChange(snap.exists ? autoMatchFromDoc(snap.id, snap.data() ?? {}) : null), onError)
}
