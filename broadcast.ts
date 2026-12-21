import 'server-only'
import { firestore, isFirebaseConfigured } from '@/lib/firebase'
import { requireStaffRole } from '@/lib/roles'
import { getScheduledMatch, type ScheduledMatch } from '@/lib/scheduled-matches'
import { HttpError, type SessionUser } from '@/lib/session'
import { logAudit } from '@/lib/audit'

const ID = /^[A-Za-z0-9]{1,64}$/
const doc = () => firestore().collection('config').doc('broadcast')

/** The match pinned to the Main Broadcast hero, or null when none is pinned or it can no longer be shown. */
export async function getFeaturedMatch(): Promise<ScheduledMatch | null> {
  if (!isFirebaseConfigured()) return null
  const matchId = (await doc().get()).data()?.matchId
  if (typeof matchId !== 'string') return null
  const match = await getScheduledMatch(matchId)
  return match && match.stream && match.status !== 'complete' ? match : null
}

export async function featureMatch(actor: SessionUser, matchId: string): Promise<void> {
  await requireStaffRole(actor, 'broadcast')
  if (!isFirebaseConfigured()) throw new HttpError(503, 'Firestore is not configured yet.')
  if (!ID.test(matchId)) throw new HttpError(400, 'Invalid match.')
  const match = await getScheduledMatch(matchId)
  if (!match) throw new HttpError(404, 'Match not found.')
  if (!match.stream) throw new HttpError(400, 'This match has no stream to feature.')
  if (match.status === 'complete') throw new HttpError(400, 'A finished match cannot be featured.')
  await doc().set({ matchId, featuredBy: actor.id, featuredAt: new Date() })
  await logAudit(actor, 'broadcast.feature', { matchId })
}

export async function clearFeatured(actor: SessionUser): Promise<void> {
  await requireStaffRole(actor, 'broadcast')
  if (!isFirebaseConfigured()) throw new HttpError(503, 'Firestore is not configured yet.')
  await doc().delete()
  await logAudit(actor, 'broadcast.clear')
}
