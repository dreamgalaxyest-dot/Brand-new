import 'server-only'
import { FieldValue } from 'firebase-admin/firestore'
import { firestore, isFirebaseConfigured } from '@/lib/firebase'
import { createNotifications, type NewNotification } from '@/lib/notifications'
import { pointEventDoc, dailyDoc } from '@/lib/points'
import { dayKey, formatDollars } from '@/lib/progression'
import { fromDoc, type ScheduledMatch } from '@/lib/scheduled-matches'
import { HttpError, type SessionUser } from '@/lib/session'

type Reader = {
  get: (query: FirebaseFirestore.Query) => Promise<FirebaseFirestore.QuerySnapshot>
  getAll: (...refs: FirebaseFirestore.DocumentReference[]) => Promise<FirebaseFirestore.DocumentSnapshot[]>
}

type Refund = { userName: string; backingCents: number; extraCents: number }
type Reversal = { userId: string; userName: string; key: string; type: 'sr' | 'br'; points: number }

type Plan = {
  match: ScheduledMatch
  backers: { ref: FirebaseFirestore.DocumentReference; userId: string; amountCents: number; payment: string; day: string }[]
  extraLedger: { ref: FirebaseFirestore.DocumentReference; kind: string }[]
  extraOfferIds: string[]
  pendingOfferRefs: FirebaseFirestore.DocumentReference[]
  refunds: Map<string, Refund>
  reversals: Reversal[]
}

export type CancelImpact = {
  matchId: string
  title: string
  status: string
  backerCount: number
  refundCents: number
  players: { id: string; name: string }[]
  reversals: { userId: string; userName: string; type: 'sr' | 'br'; points: number }[]
}

export type CancelResult = { refundedCents: number; usersRefunded: number; reversals: number; notified: number }

const MATCH_ID = /^[A-Za-z0-9]{1,64}$/

function dbReader(): Reader {
  const db = firestore()
  return { get: (q) => q.get(), getAll: (...refs) => db.getAll(...refs) }
}

function txReader(tx: FirebaseFirestore.Transaction): Reader {
  return { get: (q) => tx.get(q), getAll: (...refs) => tx.getAll(...refs) }
}

/** Reads everything a cancellation touches. Inside a transaction every read happens before any write. */
async function loadPlan(read: Reader, matchId: string): Promise<Plan> {
  const db = firestore()
  const matchRef = db.collection('scheduledMatches').doc(matchId)
  const [matchSnap] = await read.getAll(matchRef)
  if (!matchSnap.exists) throw new HttpError(404, 'Match not found.')
  const match = fromDoc(matchSnap.id, matchSnap.data() ?? {})

  const [backerSnap, ledgerSnap, offerSnap] = await Promise.all([
    read.get(matchRef.collection('backers')),
    read.get(db.collection('extraLedger').where('matchId', '==', matchId)),
    read.get(db.collection('extraOffers').where('matchId', '==', matchId)),
  ])

  const names = new Map<string, string>(match.players.map((p) => [p.id, p.name]))
  const refunds = new Map<string, Refund>()
  const entry = (userId: string, userName: string) => {
    const existing = refunds.get(userId)
    if (existing) return existing
    const created: Refund = { userName: userName || names.get(userId) || 'Backer', backingCents: 0, extraCents: 0 }
    refunds.set(userId, created)
    return created
  }

  const backers = backerSnap.docs.map((doc) => {
    const d = doc.data()
    const userId = String(d.userId ?? doc.id)
    const amountCents = Number(d.amountCents ?? 0)
    const payment = String(d.payment ?? 'pledged')
    const row = entry(userId, String(d.userName ?? ''))
    // An unpaid pledge never took money, so it is voided without a refund line.
    if (payment === 'paid') row.backingCents += amountCents
    return {
      ref: doc.ref,
      userId,
      amountCents,
      payment,
      day: dayKey(d.createdAt?.toDate?.() ?? new Date()),
    }
  })

  const extraOfferIds = new Set<string>()
  const extraBackers = new Map<string, string>()
  const extraLedger = ledgerSnap.docs.map((doc) => {
    const d = doc.data()
    const backerId = String(d.backerId ?? '')
    if (backerId && d.status !== 'cancelled') {
      entry(backerId, String(d.backerName ?? '')).extraCents += Number(d.principalCents ?? 0)
      if (d.offerId) {
        extraOfferIds.add(String(d.offerId))
        extraBackers.set(String(d.offerId), backerId)
      }
    }
    return { ref: doc.ref, kind: String(d.kind ?? '') }
  })

  const pendingOfferRefs = offerSnap.docs.filter((d) => d.data().status === 'pending').map((d) => d.ref)

  // Rating history: find the point awards this match produced so they can be reversed one-for-one.
  const eventLookups: { userId: string; key: string; ref: FirebaseFirestore.DocumentReference }[] = []
  for (const b of backers) eventLookups.push({ userId: b.userId, key: `br_${matchId}`, ref: pointEventDoc(b.userId, `br_${matchId}`) })
  for (const [offerId, backerId] of extraBackers) {
    eventLookups.push({ userId: backerId, key: `xbr_${offerId}`, ref: pointEventDoc(backerId, `xbr_${offerId}`) })
  }
  for (const p of match.players) eventLookups.push({ userId: p.id, key: `sr_${matchId}`, ref: pointEventDoc(p.id, `sr_${matchId}`) })

  const reversals: Reversal[] = []
  if (eventLookups.length) {
    const snaps = await read.getAll(...eventLookups.map((l) => l.ref))
    snaps.forEach((snap, i) => {
      if (!snap.exists) return
      const d = snap.data() ?? {}
      const points = Number(d.points ?? 0)
      if (!points) return
      const { userId, key } = eventLookups[i]
      reversals.push({
        userId,
        userName: names.get(userId) ?? refunds.get(userId)?.userName ?? 'Player',
        key,
        type: d.type === 'sr' ? 'sr' : 'br',
        points,
      })
    })
  }

  return { match, backers, extraLedger, extraOfferIds: [...extraOfferIds], pendingOfferRefs, refunds, reversals }
}

function assertCancellable(match: ScheduledMatch) {
  if (match.status === 'cancelled') throw new HttpError(409, 'This match is already cancelled.')
  if (match.status === 'complete') throw new HttpError(400, 'A completed match cannot be cancelled.')
}

export async function getCancelImpact(matchId: string): Promise<CancelImpact> {
  if (!isFirebaseConfigured()) throw new HttpError(503, 'Firestore is not configured yet.')
  if (!MATCH_ID.test(matchId)) throw new HttpError(400, 'Invalid match.')
  const plan = await loadPlan(dbReader(), matchId)
  let refundCents = 0
  for (const r of plan.refunds.values()) refundCents += r.backingCents + r.extraCents
  return {
    matchId,
    title: plan.match.title,
    status: plan.match.status,
    backerCount: plan.refunds.size,
    refundCents,
    players: plan.match.players,
    reversals: plan.reversals.map(({ userId, userName, type, points }) => ({ userId, userName, type, points })),
  }
}

export function validateCancelReason(raw: unknown): string {
  const reason = typeof raw === 'string' ? raw.trim() : ''
  if (reason.length < 5 || reason.length > 300) throw new HttpError(400, 'Give a cancellation reason of 5-300 characters.')
  return reason
}

/**
 * One Firestore transaction: match status, every refund and wallet-ledger line, rating reversals, the
 * audit entry and daily-cap restoration commit together or not at all. Notifications go out afterwards
 * because they live in Postgres; a failure there never undoes the refund.
 */
export async function cancelMatch(admin: SessionUser, matchId: string, reason: string): Promise<CancelResult> {
  if (!isFirebaseConfigured()) throw new HttpError(503, 'Firestore is not configured yet.')
  if (!MATCH_ID.test(matchId)) throw new HttpError(400, 'Invalid match.')
  const db = firestore()
  const matchRef = db.collection('scheduledMatches').doc(matchId)
  const now = new Date()

  const outcome = await db.runTransaction(async (tx) => {
    const plan = await loadPlan(txReader(tx), matchId)
    assertCancellable(plan.match)

    let refundedCents = 0
    for (const [userId, refund] of plan.refunds) {
      const amountCents = refund.backingCents + refund.extraCents
      if (amountCents <= 0) continue
      refundedCents += amountCents
      tx.create(db.collection('walletLedger').doc(`refund_${matchId}_${userId}`), {
        userId,
        type: 'refund',
        matchId,
        matchTitle: plan.match.title,
        amountCents,
        backingCents: refund.backingCents,
        extraBackingCents: refund.extraCents,
        reason,
        createdBy: admin.id,
        createdAt: now,
      })
    }

    for (const b of plan.backers) {
      tx.update(b.ref, {
        payment: b.payment === 'paid' ? 'refunded' : 'void',
        refundedAt: now,
        cancelled: true,
      })
      tx.set(
        dailyDoc(b.userId, b.day),
        { spentCents: FieldValue.increment(-b.amountCents), playersBacked: FieldValue.increment(-1), updatedAt: now },
        { merge: true },
      )
    }

    for (const row of plan.extraLedger) {
      tx.update(row.ref, row.kind === 'loan' ? { status: 'cancelled', cancelledAt: now } : { cancelled: true, cancelledAt: now })
    }
    for (const ref of plan.pendingOfferRefs) tx.update(ref, { status: 'withdrawn', updatedAt: now })

    for (const r of plan.reversals) {
      tx.create(pointEventDoc(r.userId, `rev_${r.key}`), {
        type: r.type,
        points: -r.points,
        label: `Reversed: ${plan.match.title} cancelled`,
        reversalOf: r.key,
        matchId,
        createdAt: now,
      })
      tx.set(
        db.collection('points').doc(r.userId),
        { [r.type === 'sr' ? 'srPoints' : 'brPoints']: FieldValue.increment(-r.points), updatedAt: now },
        { merge: true },
      )
    }

    tx.update(matchRef, {
      status: 'cancelled',
      previousStatus: plan.match.status,
      cancelReason: reason,
      cancelledAt: now,
      cancelledBy: admin.id,
      updatedAt: now,
    })

    tx.create(db.collection('auditLog').doc(), {
      actorId: admin.id,
      actorEmail: admin.email,
      action: 'match.cancel',
      detail: {
        adminId: admin.id,
        matchId,
        matchTitle: plan.match.title,
        reason,
        refundedCents,
        usersRefunded: plan.refunds.size,
        reversals: plan.reversals.length,
      },
      at: now,
    })

    return { plan, refundedCents }
  })

  const { plan, refundedCents } = outcome
  const reverted = new Map<string, number>()
  for (const r of plan.reversals) reverted.set(r.userId, (reverted.get(r.userId) ?? 0) + r.points)

  const notices: NewNotification[] = []
  const notified = new Set<string>()
  const link = `/crowdfund/${matchId}`
  for (const [userId, refund] of plan.refunds) {
    const amountCents = refund.backingCents + refund.extraCents
    const points = reverted.get(userId)
    notices.push({
      userId,
      type: 'refund',
      title: `${plan.match.title} was cancelled`,
      message:
        `${amountCents > 0 ? `You were refunded ${formatDollars(amountCents)} in full.` : 'Your pledge was voided.'}` +
        `${points ? ` ${Math.round(points)} rating points from this match were reversed.` : ''} Reason: ${reason}`,
      link,
    })
    notified.add(userId)
  }
  for (const p of plan.match.players) {
    if (notified.has(p.id)) continue
    const points = reverted.get(p.id)
    notices.push({
      userId: p.id,
      type: 'match_cancelled',
      title: `${plan.match.title} was cancelled`,
      message: `Staff cancelled this match.${points ? ` ${Math.round(points)} rating points were reversed.` : ''} Reason: ${reason}`,
      link,
    })
    notified.add(p.id)
  }
  const sent = await createNotifications(notices)

  return { refundedCents, usersRefunded: plan.refunds.size, reversals: plan.reversals.length, notified: sent }
}
