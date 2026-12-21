import 'server-only'
import { FieldValue } from 'firebase-admin/firestore'
import { firestore, isFirebaseConfigured } from '@/lib/firebase'
import { rankTiers, tierForRating, type RankTier } from '@/lib/data'
import { assertNotLocked } from '@/lib/account-lock'
import { FORMAT_PLAYERS } from '@/lib/extra-terms'
import { creditPointsInTx, dailyDoc } from '@/lib/points'
import {
  BACKER_GATE,
  DAILY_CAP_CENTS,
  MATCH_FORMATS,
  MAX_BACKING,
  TIER_MIN_BACKING,
  brPointsFor,
  formatDollars,
  toCents,
  type MatchFormat,
  type PlayerMode,
} from '@/lib/progression'
import { hasStaffRole } from '@/lib/roles'
import { HttpError, type SessionUser } from '@/lib/session'
import { PLATFORM_LABELS, parseStreamUrl, type StreamSource } from '@/lib/stream-embed'

/** Without a payment processor, pledges only count toward points in development. */
export const AUTO_SETTLE_PLEDGES = process.env.NODE_ENV !== 'production'

export type ScheduledStatus = 'crowdfunding' | 'funded' | 'live' | 'stopped' | 'complete' | 'cancelled'
const STATUSES: readonly ScheduledStatus[] = ['crowdfunding', 'funded', 'live', 'stopped', 'complete', 'cancelled']

/** Firestore document `scheduledMatches/{id}`; each backing lives in `scheduledMatches/{id}/backers/{userId}`. */
export type ScheduledMatch = {
  id: string
  title: string
  game: string
  format: MatchFormat
  hostId: string
  hostName: string
  hostTier: RankTier
  minBackingCents: number
  startsAt: string
  status: ScheduledStatus
  backerCount: number
  raisedCents: number
  /** Extra backing accepted by every player once the match is live. */
  extraRaisedCents: number
  /** Competitors playing the match; the host is always the first. */
  players: { id: string; name: string }[]
  stream: StreamSource | null
  createdAt: string
}

export type MatchInput = { title: string; game: string; format: string; startsAt: string; streamUrl: string }

export function fromDoc(id: string, d: FirebaseFirestore.DocumentData): ScheduledMatch {
  const tier: RankTier = rankTiers.some((t) => t.tier === d.hostTier) ? d.hostTier : 'Bronze'
  const players: { id: string; name: string }[] = Array.isArray(d.players)
    ? d.players
        .filter((p: { id?: unknown }) => typeof p?.id === 'string')
        .map((p: { id: string; name?: unknown }) => ({ id: p.id, name: String(p.name ?? '') }))
    : []
  if (!players.length) players.push({ id: String(d.hostId ?? ''), name: String(d.hostName ?? '') })
  return {
    id,
    title: String(d.title ?? ''),
    game: String(d.game ?? ''),
    format: MATCH_FORMATS.some((f) => f.id === d.format) ? d.format : '1v1',
    hostId: String(d.hostId ?? ''),
    hostName: String(d.hostName ?? ''),
    hostTier: tier,
    minBackingCents: Number(d.minBackingCents ?? toCents(TIER_MIN_BACKING[tier])),
    startsAt: d.startsAt?.toDate?.().toISOString() ?? '',
    status: STATUSES.includes(d.status) ? d.status : 'crowdfunding',
    backerCount: Number(d.backerCount ?? 0),
    raisedCents: Number(d.raisedCents ?? 0),
    extraRaisedCents: Number(d.extraRaisedCents ?? 0),
    players,
    stream: d.stream && d.stream.platform ? d.stream : null,
    createdAt: d.createdAt?.toDate?.().toISOString() ?? '',
  }
}

export async function listScheduledMatches(status?: ScheduledStatus[], limit = 60): Promise<ScheduledMatch[]> {
  if (!isFirebaseConfigured()) return []
  try {
    const collection = firestore().collection('scheduledMatches')
    if (!status?.length) {
      const snap = await collection.orderBy('startsAt', 'asc').limit(limit).get()
      return snap.docs.map((doc) => fromDoc(doc.id, doc.data()))
    }
    // A status filter combined with an orderBy needs a composite index, so sort the filtered set here.
    const snap = await collection.where('status', 'in', status).get()
    return snap.docs
      .map((doc) => fromDoc(doc.id, doc.data()))
      .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
      .slice(0, limit)
  } catch (error) {
    console.error('[scheduled-matches] list failed', error)
    return []
  }
}

export async function getScheduledMatch(id: string): Promise<ScheduledMatch | null> {
  if (!isFirebaseConfigured() || !/^[A-Za-z0-9]{1,64}$/.test(id)) return null
  try {
    const snap = await firestore().collection('scheduledMatches').doc(id).get()
    return snap.exists ? fromDoc(snap.id, snap.data() ?? {}) : null
  } catch (error) {
    console.error('[scheduled-matches] get failed', error)
    return null
  }
}

/** Ids of matches the user has already backed, for disabling the pledge button. */
export async function getBackedMatchIds(userId: string, matchIds: string[]): Promise<Set<string>> {
  const backed = new Set<string>()
  if (!matchIds.length || !isFirebaseConfigured()) return backed
  try {
    const db = firestore()
    const snaps = await db.getAll(
      ...matchIds.map((id) => db.collection('scheduledMatches').doc(id).collection('backers').doc(userId)),
    )
    snaps.forEach((snap, i) => snap.exists && backed.add(matchIds[i]))
  } catch (error) {
    console.error('[scheduled-matches] backed lookup failed', error)
  }
  return backed
}

export function validateMatchInput(raw: Record<string, unknown>): MatchInput {
  const text = (key: string) => (typeof raw[key] === 'string' ? (raw[key] as string).trim() : '')
  const title = text('title')
  const game = text('game')
  const format = text('format')
  const startsAt = text('startsAt')
  const streamUrl = text('streamUrl')
  if (title.length < 3 || title.length > 80) throw new HttpError(400, 'Title must be 3-80 characters.')
  if (game.length < 2 || game.length > 60) throw new HttpError(400, 'Enter the game title and edition.')
  if (!MATCH_FORMATS.some((f) => f.id === format)) throw new HttpError(400, 'Choose a match format.')
  const when = new Date(startsAt)
  if (Number.isNaN(when.getTime()) || when.getTime() < Date.now() - 60_000) {
    throw new HttpError(400, 'Pick a start time in the future.')
  }
  return { title, game, format, startsAt, streamUrl }
}

function parseEmbeddableStream(url: string): StreamSource | null {
  if (!url) return null
  const parsed = parseStreamUrl(url)
  if ('error' in parsed) throw new HttpError(400, parsed.error)
  if (parsed.source.platform !== 'twitch' && parsed.source.platform !== 'youtube') {
    throw new HttpError(400, `${PLATFORM_LABELS[parsed.source.platform]} streams are not supported. Use Twitch or YouTube.`)
  }
  return parsed.source
}

export async function createScheduledMatch(user: SessionUser, input: MatchInput, tier: RankTier): Promise<string> {
  if (!isFirebaseConfigured()) throw new HttpError(503, 'Firestore is not configured yet.')
  await assertNotLocked(user.id)
  const stream = parseEmbeddableStream(input.streamUrl)
  const db = firestore()
  const MAX_OPEN = 5
  const openQuery = db
    .collection('scheduledMatches')
    .where('hostId', '==', user.id)
    .where('status', 'in', ['crowdfunding', 'funded', 'live'])
    .limit(MAX_OPEN)
  const ref = db.collection('scheduledMatches').doc()
  // The query is read inside the transaction, so two simultaneous requests cannot both pass the cap.
  await db.runTransaction(async (tx) => {
    const open = await tx.get(openQuery)
    if (open.size >= MAX_OPEN) throw new HttpError(400, `You can host up to ${MAX_OPEN} open matches at a time.`)
    tx.create(ref, {
      title: input.title,
      game: input.game,
      format: input.format,
      hostId: user.id,
      hostName: user.name,
      hostTier: tier,
      minBackingCents: toCents(TIER_MIN_BACKING[tier]),
      startsAt: new Date(input.startsAt),
      status: 'crowdfunding',
      backerCount: 0,
      raisedCents: 0,
      extraRaisedCents: 0,
      players: [{ id: user.id, name: user.name }],
      playerIds: [user.id],
      stream,
      createdAt: new Date(),
    })
  })
  return ref.id
}

/** A Competitor takes an open player slot. Locked accounts cannot enter, and slots close once the match is live. */
export async function joinMatch(user: SessionUser, matchId: string): Promise<void> {
  if (!isFirebaseConfigured()) throw new HttpError(503, 'Firestore is not configured yet.')
  if (!/^[A-Za-z0-9]{1,64}$/.test(matchId)) throw new HttpError(400, 'Invalid match.')
  await assertNotLocked(user.id)
  const db = firestore()
  const matchRef = db.collection('scheduledMatches').doc(matchId)
  const userRef = db.collection('users').doc(user.id)
  await db.runTransaction(async (tx) => {
    const [matchSnap, userSnap] = await Promise.all([tx.get(matchRef), tx.get(userRef)])
    if (!matchSnap.exists) throw new HttpError(404, 'Match not found.')
    const match = fromDoc(matchSnap.id, matchSnap.data() ?? {})
    if (userSnap.data()?.mode === 'fan') throw new HttpError(400, 'Switch to Competitor mode to play in a match.')
    if (match.status !== 'crowdfunding' && match.status !== 'funded') throw new HttpError(400, 'Player slots are closed for this match.')
    if (match.players.some((p) => p.id === user.id)) throw new HttpError(400, 'You are already in this match.')
    if (match.players.length >= FORMAT_PLAYERS[match.format].max) throw new HttpError(400, 'Every player slot is taken.')
    const players = [...match.players, { id: user.id, name: user.name }]
    tx.update(matchRef, { players, playerIds: players.map((p) => p.id) })
  })
}

export async function leaveMatch(user: SessionUser, matchId: string): Promise<void> {
  if (!isFirebaseConfigured()) throw new HttpError(503, 'Firestore is not configured yet.')
  if (!/^[A-Za-z0-9]{1,64}$/.test(matchId)) throw new HttpError(400, 'Invalid match.')
  const db = firestore()
  const matchRef = db.collection('scheduledMatches').doc(matchId)
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(matchRef)
    if (!snap.exists) throw new HttpError(404, 'Match not found.')
    const match = fromDoc(snap.id, snap.data() ?? {})
    if (match.hostId === user.id) throw new HttpError(400, 'The host cannot leave their own match.')
    if (match.status !== 'crowdfunding' && match.status !== 'funded') throw new HttpError(400, 'Players cannot leave once the match is live.')
    if (!match.players.some((p) => p.id === user.id)) throw new HttpError(400, 'You are not in this match.')
    const players = match.players.filter((p) => p.id !== user.id)
    tx.update(matchRef, { players, playerIds: players.map((p) => p.id) })
  })
}

/**
 * Records a pledge. One pledge per user per match; the server enforces the host's tier minimum
 * and the $5 ceiling, and flips the match to `funded` the moment the backer gate is reached.
 * No card is charged yet: `payment` stays `pledged` until Stripe Checkout is connected.
 */
export async function backMatch(user: SessionUser, matchId: string, amountDollars: number): Promise<{ brPoints: number; settled: boolean }> {
  if (!isFirebaseConfigured()) throw new HttpError(503, 'Firestore is not configured yet.')
  if (!/^[A-Za-z0-9]{1,64}$/.test(matchId)) throw new HttpError(400, 'Invalid match.')
  if (!Number.isFinite(amountDollars)) throw new HttpError(400, 'Enter a valid amount.')
  const cents = toCents(amountDollars)
  const db = firestore()
  const matchRef = db.collection('scheduledMatches').doc(matchId)
  const backerRef = matchRef.collection('backers').doc(user.id)
  const userRef = db.collection('users').doc(user.id)
  const dailyRef = dailyDoc(user.id)
  return db.runTransaction(async (tx) => {
    const [matchSnap, backerSnap, userSnap, dailySnap] = await Promise.all([
      tx.get(matchRef),
      tx.get(backerRef),
      tx.get(userRef),
      tx.get(dailyRef),
    ])
    if (!matchSnap.exists) throw new HttpError(404, 'Match not found.')
    const mode: PlayerMode = userSnap.data()?.mode === 'fan' ? 'fan' : 'competitor'
    const spentCents = Number(dailySnap.data()?.spentCents ?? 0)
    const match = fromDoc(matchSnap.id, matchSnap.data() ?? {})
    if (match.status !== 'crowdfunding') throw new HttpError(400, 'This match is no longer taking opening pledges.')
    if (match.hostId === user.id) throw new HttpError(400, 'You cannot back your own match.')
    if (backerSnap.exists) throw new HttpError(400, 'You have already backed this match.')
    if (cents < match.minBackingCents || cents > toCents(MAX_BACKING)) {
      throw new HttpError(
        400,
        `Backing for this ${match.hostTier} match is between $${(match.minBackingCents / 100).toFixed(2)} and $${MAX_BACKING.toFixed(2)}.`,
      )
    }
    // Competitors can never be pushed past the daily cap; Fans back freely but their spend still credits the same ledger.
    if (mode === 'competitor' && spentCents + cents > DAILY_CAP_CENTS) {
      const left = Math.max(0, DAILY_CAP_CENTS - spentCents)
      throw new HttpError(400, `That would pass your ${formatDollars(DAILY_CAP_CENTS)} daily cap. You have ${formatDollars(left)} left today.`)
    }
    const count = match.backerCount + 1
    const brPoints = brPointsFor(cents, mode)
    const settled = AUTO_SETTLE_PLEDGES
    tx.create(backerRef, {
      userId: user.id,
      userName: user.name,
      amountCents: cents,
      mode,
      brPoints,
      payment: settled ? 'paid' : 'pledged',
      createdAt: new Date(),
    })
    tx.update(matchRef, {
      backerCount: count,
      raisedCents: match.raisedCents + cents,
      status: count >= BACKER_GATE ? 'funded' : 'crowdfunding',
    })
    tx.set(
      dailyRef,
      { spentCents: FieldValue.increment(cents), playersBacked: FieldValue.increment(1), updatedAt: new Date() },
      { merge: true },
    )
    if (settled) {
      creditPointsInTx(tx, user.id, {
        key: `br_${matchId}`,
        type: 'br',
        points: brPoints,
        label: `Backed ${match.title} · ${mode === 'fan' ? 'Fan 2x' : 'Competitor 1x'}`,
      })
    }
    return { brPoints, settled }
  })
}

/**
 * Credits Backer Rating once a pledge has actually been paid. Stripe's webhook calls this in the
 * payments phase; until then pledges only auto-settle outside production so tiers can't be farmed for free.
 */
export async function settleBacking(matchId: string, userId: string): Promise<void> {
  if (!isFirebaseConfigured()) throw new HttpError(503, 'Firestore is not configured yet.')
  const db = firestore()
  const matchRef = db.collection('scheduledMatches').doc(matchId)
  const backerRef = matchRef.collection('backers').doc(userId)
  await db.runTransaction(async (tx) => {
    const [matchSnap, backerSnap] = await Promise.all([tx.get(matchRef), tx.get(backerRef)])
    const backer = backerSnap.data()
    if (!matchSnap.exists || !backer || backer.payment === 'paid') return
    tx.update(backerRef, { payment: 'paid', paidAt: new Date() })
    creditPointsInTx(tx, userId, {
      key: `br_${matchId}`,
      type: 'br',
      points: Number(backer.brPoints ?? 0),
      label: `Backed ${String(matchSnap.data()?.title ?? 'a match')} · ${backer.mode === 'fan' ? 'Fan 2x' : 'Competitor 1x'}`,
    })
  })
}

export async function setMatchStatus(user: SessionUser, matchId: string, status: string): Promise<void> {
  if (!isFirebaseConfigured()) throw new HttpError(503, 'Firestore is not configured yet.')
  if (!STATUSES.includes(status as ScheduledStatus) || !/^[A-Za-z0-9]{1,64}$/.test(matchId)) {
    throw new HttpError(400, 'Invalid request.')
  }
  const db = firestore()
  const ref = db.collection('scheduledMatches').doc(matchId)
  const staff = await hasStaffRole(user, 'moderation')
  const target = status as ScheduledStatus
  if (target === 'cancelled') throw new HttpError(400, 'Use Cancel & refund to cancel a match.')
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref)
    if (!snap.exists) throw new HttpError(404, 'Match not found.')
    const match = fromDoc(snap.id, snap.data() ?? {})
    if (match.status === 'cancelled') throw new HttpError(400, 'A cancelled match cannot be reopened.')
    const isHost = match.hostId === user.id
    if (!isHost && !staff) throw new HttpError(403, 'Only the host or staff can change this match.')

    // Hosts move a match forward one step at a time; only staff can skip or reverse a status.
    const from = STATUSES.indexOf(match.status)
    const to = STATUSES.indexOf(target)
    if (!staff && to !== from + 1) {
      throw new HttpError(400, `A ${match.status} match cannot be moved to ${target}.`)
    }
    if (to === from) throw new HttpError(400, `This match is already ${target}.`)
    if (match.status === 'complete' && !staff) throw new HttpError(400, 'A finished match cannot be reopened.')

    if ((target === 'live' || target === 'funded') && match.backerCount < BACKER_GATE) {
      throw new HttpError(400, `A match needs ${BACKER_GATE} backers before it can start.`)
    }
    const minPlayers = FORMAT_PLAYERS[match.format].min
    if (target === 'live' && match.players.length < minPlayers) {
      throw new HttpError(400, `This match needs ${minPlayers} players before it can go live.`)
    }
    tx.update(ref, { status: target, updatedAt: new Date() })
  })
}

export { tierForRating }
