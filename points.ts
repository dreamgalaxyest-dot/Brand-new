import 'server-only'
import { FieldValue } from 'firebase-admin/firestore'
import { firestore, isFirebaseConfigured } from '@/lib/firebase'
import {
  SR_KIND_LABELS,
  dailyProgress,
  dayKey,
  srPointsFor,
  type DailyProgress,
  type SrKind,
} from '@/lib/progression'

/**
 * Firestore layout (all written server-side only):
 *   points/{userId}                 { srPoints, brPoints }
 *   points/{userId}/events/{key}    { type: 'sr' | 'br', points, label, createdAt }  (key makes awards idempotent)
 *   points/{userId}/daily/{YYYY-MM-DD} { spentCents, playersBacked }
 */

export type PointTotals = { srPoints: number; brPoints: number }

export type PointEvent = { id: string; type: 'sr' | 'br'; points: number; label: string; createdAt: string }

const ZERO: PointTotals = { srPoints: 0, brPoints: 0 }

const pointsDoc = (userId: string) => firestore().collection('points').doc(userId)

export const dailyDoc = (userId: string, day = dayKey()) => pointsDoc(userId).collection('daily').doc(day)

export const pointEventDoc = (userId: string, key: string) => pointsDoc(userId).collection('events').doc(key)

function toTotals(data: FirebaseFirestore.DocumentData | undefined): PointTotals {
  return { srPoints: Number(data?.srPoints ?? 0), brPoints: Number(data?.brPoints ?? 0) }
}

export async function getPointTotals(userId: string): Promise<PointTotals> {
  if (!isFirebaseConfigured()) return ZERO
  try {
    return toTotals((await pointsDoc(userId).get()).data())
  } catch (error) {
    console.error('[points] totals failed', error)
    return ZERO
  }
}

export async function getPointTotalsMany(userIds: string[]): Promise<Map<string, PointTotals>> {
  const result = new Map<string, PointTotals>()
  if (!userIds.length || !isFirebaseConfigured()) return result
  try {
    const db = firestore()
    const snaps = await db.getAll(...userIds.map((id) => db.collection('points').doc(id)))
    snaps.forEach((snap, i) => result.set(userIds[i], toTotals(snap.data())))
  } catch (error) {
    console.error('[points] batch totals failed', error)
  }
  return result
}

export async function getDailyProgress(userId: string): Promise<DailyProgress> {
  const day = dayKey()
  if (!isFirebaseConfigured()) return dailyProgress(0, 0, day)
  try {
    const data = (await dailyDoc(userId, day).get()).data()
    return dailyProgress(Number(data?.spentCents ?? 0), Number(data?.playersBacked ?? 0), day)
  } catch (error) {
    console.error('[points] daily failed', error)
    return dailyProgress(0, 0, day)
  }
}

export async function listPointEvents(userId: string, limit = 10): Promise<PointEvent[]> {
  if (!isFirebaseConfigured()) return []
  try {
    const snap = await pointsDoc(userId).collection('events').orderBy('createdAt', 'desc').limit(limit).get()
    return snap.docs.map((doc) => {
      const d = doc.data()
      return {
        id: doc.id,
        type: d.type === 'br' ? 'br' : 'sr',
        points: Number(d.points ?? 0),
        label: String(d.label ?? ''),
        createdAt: d.createdAt?.toDate?.().toISOString() ?? '',
      }
    })
  } catch (error) {
    console.error('[points] events failed', error)
    return []
  }
}

/** Credits points inside an existing transaction. Callers must have read nothing after their first write. */
export function creditPointsInTx(
  tx: FirebaseFirestore.Transaction,
  userId: string,
  event: { key: string; type: 'sr' | 'br'; points: number; label: string },
) {
  tx.create(pointEventDoc(userId, event.key), {
    type: event.type,
    points: event.points,
    label: event.label,
    createdAt: new Date(),
  })
  tx.set(
    pointsDoc(userId),
    { [event.type === 'sr' ? 'srPoints' : 'brPoints']: FieldValue.increment(event.points), updatedAt: new Date() },
    { merge: true },
  )
}

/** Awards SR for a verified win. Safe to call twice for the same key: the second call is a no-op. */
export async function awardSrPoints(userId: string, key: string, kind: SrKind, context: string): Promise<number> {
  if (!isFirebaseConfigured()) return 0
  const points = srPointsFor(kind)
  const db = firestore()
  return db.runTransaction(async (tx) => {
    if ((await tx.get(pointEventDoc(userId, key))).exists) return 0
    creditPointsInTx(tx, userId, { key, type: 'sr', points, label: `${SR_KIND_LABELS[kind]} · ${context}` })
    return points
  })
}

/**
 * Picks the multiplier for a bracket match: the final of a known event is a Tournament win (3x), or a
 * Championship win (5x) when the event is flagged `championship: true`. Everything else is 1x.
 */
export async function srKindForMatch(match: { tournamentId: string; nextMatchId: string | null }): Promise<SrKind> {
  if (match.nextMatchId || !isFirebaseConfigured() || !/^[A-Za-z0-9]{1,64}$/.test(match.tournamentId)) return 'match'
  try {
    const snap = await firestore().collection('events').doc(match.tournamentId).get()
    if (!snap.exists) return 'match'
    return snap.data()?.championship === true ? 'championship' : 'tournament'
  } catch (error) {
    console.error('[points] event lookup failed', error)
    return 'match'
  }
}
