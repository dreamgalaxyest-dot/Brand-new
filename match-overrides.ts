import 'server-only'
import { firestore, isFirebaseConfigured } from '@/lib/firebase'
import { logAudit } from '@/lib/audit'
import { createNotifications, type NewNotification } from '@/lib/notifications'
import { autoMatchFromDoc, type AutoMatch } from '@/lib/queue'
import { requireStaffRole } from '@/lib/roles'
import { fromDoc, type ScheduledMatch } from '@/lib/scheduled-matches'
import { HttpError, type SessionUser } from '@/lib/session'

export type MatchKind = 'scheduled' | 'auto'
export type OverrideAction = 'start' | 'stop' | 'delete'

export type AdminMatchRow = {
  id: string
  kind: MatchKind
  title: string
  status: string
  backerCount: number
  players: string[]
  startsAt: string
}

const COLLECTION: Record<MatchKind, string> = { scheduled: 'scheduledMatches', auto: 'autoMatches' }

export const isMatchKind = (v: unknown): v is MatchKind => v === 'scheduled' || v === 'auto'
export const isOverrideAction = (v: unknown): v is OverrideAction => v === 'start' || v === 'stop' || v === 'delete'

export function toScheduledRow(m: ScheduledMatch): AdminMatchRow {
  return { id: m.id, kind: 'scheduled', title: m.title, status: m.status, backerCount: m.backerCount, players: m.players.map((p) => p.name), startsAt: m.startsAt }
}

export function toAutoRow(m: AutoMatch): AdminMatchRow {
  return {
    id: m.id,
    kind: 'auto',
    title: `${m.mode === 'duel' ? '1v1 duel' : 'Solo lobby'} (${m.region})`,
    status: m.status,
    backerCount: 0,
    players: m.players.map((p) => p.name),
    startsAt: m.createdAt,
  }
}

/** Live list for the admin panel; the listener fires again on every status or backer change. */
export function subscribeAdminMatches(onChange: (rows: AdminMatchRow[]) => void, onError: (e: Error) => void): () => void {
  const db = firestore()
  let scheduled: AdminMatchRow[] = []
  let auto: AdminMatchRow[] = []
  const emit = () => onChange([...scheduled, ...auto].sort((a, b) => b.startsAt.localeCompare(a.startsAt)))
  const offScheduled = db.collection('scheduledMatches').orderBy('startsAt', 'desc').limit(100).onSnapshot((snap) => {
    scheduled = snap.docs.map((d) => toScheduledRow(fromDoc(d.id, d.data())))
    emit()
  }, onError)
  const offAuto = db.collection('autoMatches').orderBy('createdAt', 'desc').limit(100).onSnapshot((snap) => {
    auto = snap.docs.map((d) => toAutoRow(autoMatchFromDoc(d.id, d.data())))
    emit()
  }, onError)
  return () => {
    offScheduled()
    offAuto()
  }
}

const STATUS_COPY: Record<OverrideAction, { title: string; verb: string }> = {
  start: { title: 'Match started', verb: 'was started by an admin' },
  stop: { title: 'Match stopped', verb: 'was stopped by an admin' },
  delete: { title: 'Match deleted', verb: 'was deleted by an admin' },
}

/**
 * Admin-only state changes. A force start skips the backer gate and every other automated prerequisite.
 * The staff check runs here as well as in the routes, so no caller can reach the writes without it.
 */
export async function overrideMatch(admin: SessionUser, kind: MatchKind, matchId: string, action: OverrideAction): Promise<{ notified: number }> {
  await requireStaffRole(admin, 'moderation')
  if (!isFirebaseConfigured()) throw new HttpError(503, 'Firestore is not configured yet.')
  if (!/^[A-Za-z0-9]{1,64}$/.test(matchId)) throw new HttpError(400, 'Invalid match.')
  const db = firestore()
  const ref = db.collection(COLLECTION[kind]).doc(matchId)

  const outcome = await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref)
    if (!snap.exists) throw new HttpError(404, 'Match not found.')
    const data = snap.data() ?? {}
    const status = String(data.status ?? '')
    const players: { id: string }[] = Array.isArray(data.players) ? data.players : []
    const title = kind === 'scheduled' ? String(data.title ?? 'Match') : 'Your matchmaking lobby'

    if (action === 'start') {
      if (status === 'live') throw new HttpError(400, 'This match is already live.')
      if (status === 'complete' || status === 'cancelled') throw new HttpError(400, `A ${status} match cannot be started.`)
      tx.update(ref, { status: 'live', forceStartedBy: admin.id, startedAt: new Date() })
    } else if (action === 'stop') {
      if (status !== 'live' && status !== 'matched') throw new HttpError(400, 'Only a live match can be stopped.')
      tx.update(ref, { status: 'stopped', stoppedBy: admin.id, stoppedAt: new Date() })
    } else {
      if (kind === 'scheduled' && Number(data.raisedCents ?? 0) > 0 && status !== 'cancelled' && status !== 'complete') {
        throw new HttpError(400, 'This match holds backer money. Cancel and refund it first, then delete it.')
      }
      tx.delete(ref)
      if (kind === 'auto') for (const p of players) tx.delete(db.collection('playerState').doc(p.id))
    }
    return { title, playerIds: players.map((p) => p.id) }
  })

  const recipients = new Set(outcome.playerIds)
  if (kind === 'scheduled') {
    const backers = await ref.collection('backers').select().get()
    backers.docs.forEach((d) => recipients.add(d.id))
    if (action === 'delete') await db.recursiveDelete(ref)
  }
  recipients.delete(admin.id)

  const copy = STATUS_COPY[action]
  const link = action === 'delete' ? '/matches' : kind === 'auto' ? `/matchmaking/lobby/${matchId}` : `/matches/${matchId}`
  const items: NewNotification[] = [...recipients].map((userId) => ({
    userId,
    type: 'match_status',
    title: copy.title,
    message: `"${outcome.title}" ${copy.verb}.`,
    link,
  }))
  const notified = await createNotifications(items)
  await logAudit(admin, `match.${action}`, { matchId, kind, notified })
  return { notified }
}
