import 'server-only'
import { FieldValue } from 'firebase-admin/firestore'
import { firestore, isFirebaseConfigured } from '@/lib/firebase'
import { rankTiers, type RankTier } from '@/lib/data'
import {
  EXTRA_MAX_SHARE_CENTS,
  EXTRA_MIN_SHARE_CENTS,
  FORMAT_PLAYERS,
  MAX_PENDING_OFFERS_PER_BACKER,
  MS_PER_DAY,
  OFFER_TTL_MS,
  PAYBACK_DAYS_MAX,
  PAYBACK_DAYS_MIN,
  interestCapFor,
  offerTerms,
} from '@/lib/extra-terms'
import { creditPointsInTx } from '@/lib/points'
import { BR_MULTIPLIER, brPointsFor, formatDollars, type PlayerMode } from '@/lib/progression'
import { hasStaffRole } from '@/lib/roles'
import { AUTO_SETTLE_PLEDGES, fromDoc as matchFromDoc, type ScheduledMatch } from '@/lib/scheduled-matches'
import { HttpError, type SessionUser } from '@/lib/session'
import { getViewerTier } from '@/lib/viewer'

/**
 * Firestore layout (server-side writes only):
 *   extraOffers/{offerId}   an extra-backing offer on a live match; every player must accept
 *   extraLedger/{offerId}_{playerId}   one row per player after unanimous acceptance
 *       kind 'loan'    interest > 0: principal + interest owed back by the due date (status open | claimed | paid)
 *       kind 'support' no interest: a plain gift, listed in the player's "My Backers" history
 */

export type OfferStatus = 'pending' | 'accepted' | 'declined' | 'withdrawn' | 'expired'

export type ExtraOffer = {
  id: string
  matchId: string
  matchTitle: string
  backerId: string
  backerName: string
  backerTier: RankTier
  backerMode: PlayerMode
  shareCents: number
  totalCents: number
  interestPct: number
  interestCents: number
  repayCents: number
  paybackDays: number
  players: { id: string; name: string }[]
  acceptedIds: string[]
  status: OfferStatus
  expiresAt: string
  createdAt: string
}

export type LedgerKind = 'loan' | 'support'
export type LoanStatus = 'open' | 'claimed' | 'paid'

export type LedgerEntry = {
  id: string
  kind: LedgerKind
  offerId: string
  matchId: string
  matchTitle: string
  playerId: string
  playerName: string
  backerId: string
  backerName: string
  principalCents: number
  interestPct: number
  interestCents: number
  totalDueCents: number
  dueAt: string | null
  status: LoanStatus | 'none'
  createdAt: string
}

const ID = /^[A-Za-z0-9_]{1,140}$/

const iso = (value: unknown) => (value as { toDate?: () => Date } | undefined)?.toDate?.().toISOString() ?? ''

function offerFromDoc(id: string, d: FirebaseFirestore.DocumentData): ExtraOffer {
  const expiresAt = iso(d.expiresAt)
  const status: OfferStatus =
    d.status === 'pending' && expiresAt && new Date(expiresAt).getTime() < Date.now() ? 'expired' : (d.status ?? 'pending')
  return {
    id,
    matchId: String(d.matchId ?? ''),
    matchTitle: String(d.matchTitle ?? ''),
    backerId: String(d.backerId ?? ''),
    backerName: String(d.backerName ?? ''),
    backerTier: rankTiers.some((t) => t.tier === d.backerTier) ? d.backerTier : 'Bronze',
    backerMode: d.backerMode === 'fan' ? 'fan' : 'competitor',
    shareCents: Number(d.shareCents ?? 0),
    totalCents: Number(d.totalCents ?? 0),
    interestPct: Number(d.interestPct ?? 0),
    interestCents: Number(d.interestCents ?? 0),
    repayCents: Number(d.repayCents ?? 0),
    paybackDays: Number(d.paybackDays ?? 0),
    players: Array.isArray(d.players) ? d.players.map((p: { id: string; name: string }) => ({ id: String(p.id), name: String(p.name ?? '') })) : [],
    acceptedIds: Array.isArray(d.acceptedIds) ? d.acceptedIds.map(String) : [],
    status,
    expiresAt,
    createdAt: iso(d.createdAt),
  }
}

function ledgerFromDoc(id: string, d: FirebaseFirestore.DocumentData): LedgerEntry {
  return {
    id,
    kind: d.kind === 'loan' ? 'loan' : 'support',
    offerId: String(d.offerId ?? ''),
    matchId: String(d.matchId ?? ''),
    matchTitle: String(d.matchTitle ?? ''),
    playerId: String(d.playerId ?? ''),
    playerName: String(d.playerName ?? ''),
    backerId: String(d.backerId ?? ''),
    backerName: String(d.backerName ?? ''),
    principalCents: Number(d.principalCents ?? 0),
    interestPct: Number(d.interestPct ?? 0),
    interestCents: Number(d.interestCents ?? 0),
    totalDueCents: Number(d.totalDueCents ?? 0),
    dueAt: d.dueAt ? iso(d.dueAt) : null,
    status: d.status === 'open' || d.status === 'claimed' || d.status === 'paid' ? d.status : 'none',
    createdAt: iso(d.createdAt),
  }
}

const offers = () => firestore().collection('extraOffers')
const ledger = () => firestore().collection('extraLedger')

export type OfferInput = { shareCents: number; interestPct: number; paybackDays: number }

export function validateOfferInput(raw: Record<string, unknown>): OfferInput {
  const shareCents = Number(raw.shareCents)
  const interestPct = Number(raw.interestPct ?? 0)
  const paybackDays = Number(raw.paybackDays ?? 0)
  if (!Number.isInteger(shareCents) || shareCents < EXTRA_MIN_SHARE_CENTS || shareCents > EXTRA_MAX_SHARE_CENTS || shareCents % 50 !== 0) {
    throw new HttpError(
      400,
      `Each player's share must be between ${formatDollars(EXTRA_MIN_SHARE_CENTS)} and ${formatDollars(EXTRA_MAX_SHARE_CENTS)}.`,
    )
  }
  if (!Number.isInteger(interestPct) || interestPct < 0) throw new HttpError(400, 'Interest must be a whole percentage.')
  if (interestPct > 0 && (!Number.isInteger(paybackDays) || paybackDays < PAYBACK_DAYS_MIN || paybackDays > PAYBACK_DAYS_MAX)) {
    throw new HttpError(400, `Payback must be ${PAYBACK_DAYS_MIN}-${PAYBACK_DAYS_MAX} days after acceptance.`)
  }
  return { shareCents, interestPct, paybackDays: interestPct > 0 ? paybackDays : 0 }
}

/** Creates a pending offer. The terms are fixed here, on the server, from the backer's real tier and mode. */
export async function createOffer(user: SessionUser, matchId: string, input: OfferInput): Promise<string> {
  if (!isFirebaseConfigured()) throw new HttpError(503, 'Firestore is not configured yet.')
  if (!/^[A-Za-z0-9]{1,64}$/.test(matchId)) throw new HttpError(400, 'Invalid match.')
  const db = firestore()
  const [matchSnap, userSnap] = await Promise.all([
    db.collection('scheduledMatches').doc(matchId).get(),
    db.collection('users').doc(user.id).get(),
  ])
  if (!matchSnap.exists) throw new HttpError(404, 'Match not found.')
  const match = matchFromDoc(matchSnap.id, matchSnap.data() ?? {})
  if (match.status !== 'live') throw new HttpError(400, 'Extra backing opens once the match is live.')
  if (match.players.length < FORMAT_PLAYERS[match.format].min) throw new HttpError(400, 'This match is still waiting for its players.')
  if (match.players.some((p) => p.id === user.id)) throw new HttpError(400, 'Players cannot extra-back their own match.')

  const mode: PlayerMode = userSnap.data()?.mode === 'fan' ? 'fan' : 'competitor'
  const tier = await getViewerTier(user)
  if (input.interestPct > 0) {
    if (mode !== 'competitor') throw new HttpError(403, 'Only Competitors can attach interest to extra backing.')
    const cap = interestCapFor(tier)
    if (cap === 0) throw new HttpError(403, 'Interest terms unlock at Gold tier.')
    if (input.interestPct > cap) throw new HttpError(400, `${tier} backers can charge up to ${cap}% interest.`)
  }

  const terms = offerTerms(match.players.length, input.shareCents, input.interestPct)
  const pendingQuery = offers().where('matchId', '==', matchId).where('backerId', '==', user.id).where('status', '==', 'pending')
  const ref = offers().doc()
  // The pending count is read inside the transaction so parallel requests cannot all slip under the cap.
  await db.runTransaction(async (tx) => {
    const pending = await tx.get(pendingQuery.limit(MAX_PENDING_OFFERS_PER_BACKER))
    if (pending.size >= MAX_PENDING_OFFERS_PER_BACKER) {
      throw new HttpError(400, `You can have ${MAX_PENDING_OFFERS_PER_BACKER} pending offers on a match at a time.`)
    }
    tx.create(ref, {
      matchId,
      matchTitle: match.title,
      backerId: user.id,
      backerName: user.name,
      backerTier: tier,
      backerMode: mode,
      shareCents: terms.shareCents,
      totalCents: terms.totalCents,
      interestPct: terms.interestPct,
      interestCents: terms.interestCents,
      repayCents: terms.repayCents,
      paybackDays: input.paybackDays,
      players: match.players,
      playerIds: match.players.map((p) => p.id),
      acceptedIds: [],
      status: 'pending',
      payment: 'pledged',
      expiresAt: new Date(Date.now() + OFFER_TTL_MS),
      createdAt: new Date(),
    })
  })
  return ref.id
}

/**
 * A player accepts or declines. Terms apply only when every player has accepted; one decline voids the
 * offer. On unanimous acceptance each player gets a ledger row (a dated loan, or a plain support entry).
 */
export async function respondToOffer(user: SessionUser, offerId: string, accept: boolean): Promise<void> {
  if (!isFirebaseConfigured()) throw new HttpError(503, 'Firestore is not configured yet.')
  if (!ID.test(offerId)) throw new HttpError(400, 'Invalid offer.')
  const db = firestore()
  const offerRef = offers().doc(offerId)
  await db.runTransaction(async (tx) => {
    const offerSnap = await tx.get(offerRef)
    if (!offerSnap.exists) throw new HttpError(404, 'Offer not found.')
    const offer = offerFromDoc(offerSnap.id, offerSnap.data() ?? {})
    const matchRef = db.collection('scheduledMatches').doc(offer.matchId)
    const matchSnap = await tx.get(matchRef)
    if (!offer.players.some((p) => p.id === user.id)) throw new HttpError(403, 'Only players in this match can respond.')
    if (offer.status !== 'pending') throw new HttpError(400, 'This offer is no longer open.')
    if (offer.acceptedIds.includes(user.id)) throw new HttpError(400, 'You already accepted this offer.')
    if (!matchSnap.exists || matchSnap.data()?.status !== 'live') throw new HttpError(400, 'The match is no longer live.')

    if (!accept) {
      tx.update(offerRef, { status: 'declined', declinedBy: user.id, resolvedAt: new Date() })
      return
    }
    const acceptedIds = [...offer.acceptedIds, user.id]
    if (acceptedIds.length < offer.players.length) {
      tx.update(offerRef, { acceptedIds })
      return
    }

    const now = new Date()
    const isLoan = offer.interestPct > 0
    const dueAt = isLoan ? new Date(now.getTime() + offer.paybackDays * MS_PER_DAY) : null
    for (const player of offer.players) {
      tx.create(ledger().doc(`${offer.id}_${player.id}`), {
        kind: isLoan ? 'loan' : 'support',
        offerId: offer.id,
        matchId: offer.matchId,
        matchTitle: offer.matchTitle,
        playerId: player.id,
        playerName: player.name,
        backerId: offer.backerId,
        backerName: offer.backerName,
        principalCents: offer.shareCents,
        interestPct: offer.interestPct,
        interestCents: isLoan ? offer.interestCents : 0,
        totalDueCents: isLoan ? offer.repayCents : 0,
        dueAt,
        status: isLoan ? 'open' : 'none',
        createdAt: now,
      })
    }
    tx.update(offerRef, { status: 'accepted', acceptedIds, resolvedAt: now, dueAt })
    tx.update(matchRef, { extraRaisedCents: FieldValue.increment(offer.totalCents) })
    if (AUTO_SETTLE_PLEDGES) {
      tx.update(offerRef, { payment: 'paid' })
      creditPointsInTx(tx, offer.backerId, {
        key: `xbr_${offer.id}`,
        type: 'br',
        points: brPointsFor(offer.totalCents, offer.backerMode),
        label: `Extra backing on ${offer.matchTitle} · ${offer.backerMode === 'fan' ? 'Fan 2x' : 'Competitor 1x'}`,
      })
    }
  })
}

export async function withdrawOffer(user: SessionUser, offerId: string): Promise<void> {
  if (!isFirebaseConfigured()) throw new HttpError(503, 'Firestore is not configured yet.')
  if (!ID.test(offerId)) throw new HttpError(400, 'Invalid offer.')
  const db = firestore()
  const ref = offers().doc(offerId)
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref)
    if (!snap.exists) throw new HttpError(404, 'Offer not found.')
    if (snap.data()?.backerId !== user.id) throw new HttpError(403, 'Only the backer can withdraw this offer.')
    if (snap.data()?.status !== 'pending') throw new HttpError(400, 'This offer is no longer open.')
    tx.update(ref, { status: 'withdrawn', resolvedAt: new Date() })
  })
}

/** Credits the backer's BR once Stripe confirms payment for an accepted offer (called from the payments webhook). */
export async function settleExtraOffer(offerId: string): Promise<void> {
  if (!isFirebaseConfigured()) throw new HttpError(503, 'Firestore is not configured yet.')
  const db = firestore()
  const ref = offers().doc(offerId)
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref)
    const data = snap.data()
    if (!data || data.status !== 'accepted' || data.payment === 'paid') return
    const offer = offerFromDoc(snap.id, data)
    tx.update(ref, { payment: 'paid', paidAt: new Date() })
    creditPointsInTx(tx, offer.backerId, {
      key: `xbr_${offer.id}`,
      type: 'br',
      points: (offer.totalCents / 100) * BR_MULTIPLIER[offer.backerMode],
      label: `Extra backing on ${offer.matchTitle} · ${offer.backerMode === 'fan' ? 'Fan 2x' : 'Competitor 1x'}`,
    })
  })
}

export async function listMatchOffers(matchId: string, limit = 20): Promise<ExtraOffer[]> {
  if (!isFirebaseConfigured() || !/^[A-Za-z0-9]{1,64}$/.test(matchId)) return []
  try {
    const snap = await offers().where('matchId', '==', matchId).limit(60).get()
    return snap.docs
      .map((d) => offerFromDoc(d.id, d.data()))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, limit)
  } catch (error) {
    console.error('[extra-backing] match offers failed', error)
    return []
  }
}

/** Offers waiting on this player's answer. */
export async function listOffersAwaiting(userId: string): Promise<ExtraOffer[]> {
  if (!isFirebaseConfigured()) return []
  try {
    const snap = await offers().where('playerIds', 'array-contains', userId).limit(60).get()
    return snap.docs
      .map((d) => offerFromDoc(d.id, d.data()))
      .filter((o) => o.status === 'pending' && !o.acceptedIds.includes(userId))
      .sort((a, b) => a.expiresAt.localeCompare(b.expiresAt))
  } catch (error) {
    console.error('[extra-backing] awaiting offers failed', error)
    return []
  }
}

async function queryLedger(field: 'playerId' | 'backerId', userId: string, kind: LedgerKind): Promise<LedgerEntry[]> {
  if (!isFirebaseConfigured()) return []
  try {
    const snap = await ledger().where(field, '==', userId).where('kind', '==', kind).limit(100).get()
    return snap.docs.map((d) => ledgerFromDoc(d.id, d.data()))
  } catch (error) {
    console.error('[extra-backing] ledger failed', error)
    return []
  }
}

const byDue = (a: LedgerEntry, b: LedgerEntry) => (a.dueAt ?? '').localeCompare(b.dueAt ?? '')

/** Interest-bearing backing the player still has to repay, soonest due first. */
export async function listLoansOwed(userId: string): Promise<LedgerEntry[]> {
  return (await queryLedger('playerId', userId, 'loan')).sort(byDue)
}

/** Loans other players owe this backer. */
export async function listLoansReceivable(userId: string): Promise<LedgerEntry[]> {
  return (await queryLedger('backerId', userId, 'loan')).sort(byDue)
}

/** Every no-interest extra backing the player has received, newest first. */
export async function listSupporters(userId: string): Promise<LedgerEntry[]> {
  return (await queryLedger('playerId', userId, 'support')).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

/** The player repays a loan. In production this records a claim the backer confirms; in development it settles at once. */
export async function repayLoan(user: SessionUser, entryId: string): Promise<'paid' | 'claimed'> {
  if (!isFirebaseConfigured()) throw new HttpError(503, 'Firestore is not configured yet.')
  if (!ID.test(entryId)) throw new HttpError(400, 'Invalid repayment.')
  const ref = ledger().doc(entryId)
  return firestore().runTransaction(async (tx) => {
    const snap = await tx.get(ref)
    const d = snap.data()
    if (!d || d.kind !== 'loan') throw new HttpError(404, 'Repayment not found.')
    if (d.playerId !== user.id) throw new HttpError(403, 'Only the player who owes this can repay it.')
    if (d.status !== 'open') throw new HttpError(400, d.status === 'paid' ? 'Already repaid.' : 'Waiting for the backer to confirm.')
    const next = AUTO_SETTLE_PLEDGES ? 'paid' : 'claimed'
    tx.update(ref, { status: next, repaidAt: new Date() })
    return next
  })
}

/** The backer (or moderation staff, for disputes) confirms the money arrived and clears the debt. */
export async function confirmRepayment(user: SessionUser, entryId: string): Promise<void> {
  if (!isFirebaseConfigured()) throw new HttpError(503, 'Firestore is not configured yet.')
  if (!ID.test(entryId)) throw new HttpError(400, 'Invalid repayment.')
  const staff = await hasStaffRole(user, 'moderation')
  const ref = ledger().doc(entryId)
  await firestore().runTransaction(async (tx) => {
    const snap = await tx.get(ref)
    const d = snap.data()
    if (!d || d.kind !== 'loan') throw new HttpError(404, 'Repayment not found.')
    if (d.backerId !== user.id && !staff) throw new HttpError(403, 'Only the backer can confirm a repayment.')
    if (d.status === 'paid') return
    tx.update(ref, { status: 'paid', confirmedBy: user.id, confirmedAt: new Date() })
  })
}

export type ReciprocityItem = { backerId: string; backerName: string; supportedCents: number; matches: ScheduledMatch[] }

/** Backers who gave this player no-interest extra backing and are live or scheduled now. */
export async function getReciprocity(userId: string): Promise<ReciprocityItem[]> {
  const support = await queryLedger('playerId', userId, 'support')
  const backers = new Map<string, { name: string; cents: number }>()
  for (const entry of support.sort((a, b) => b.createdAt.localeCompare(a.createdAt))) {
    const known = backers.get(entry.backerId)
    backers.set(entry.backerId, { name: entry.backerName, cents: (known?.cents ?? 0) + entry.principalCents })
  }
  const items = await Promise.all(
    [...backers.entries()].slice(0, 10).map(async ([backerId, info]) => {
      try {
        const snap = await firestore().collection('scheduledMatches').where('playerIds', 'array-contains', backerId).limit(10).get()
        const matches = snap.docs
          .map((d) => matchFromDoc(d.id, d.data()))
          .filter((m) => ['crowdfunding', 'funded', 'live'].includes(m.status) && !m.players.some((p) => p.id === userId))
          .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
        return { backerId, backerName: info.name, supportedCents: info.cents, matches }
      } catch (error) {
        console.error('[extra-backing] reciprocity lookup failed', error)
        return { backerId, backerName: info.name, supportedCents: info.cents, matches: [] }
      }
    }),
  )
  return items.filter((item) => item.matches.length > 0)
}
