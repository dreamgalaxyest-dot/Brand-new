import 'server-only'
import { firestore, isFirebaseConfigured } from '@/lib/firebase'
import type { EventStatus, TournamentEvent } from '@/lib/data'
import { HttpError, type SessionUser } from '@/lib/session'
import { TOURNAMENT_FORMAT_IDS } from '@/lib/tournament-formats'

const STATUSES: EventStatus[] = ['live', 'registering', 'upcoming', 'complete']
const MAX_EVENTS_PER_USER = 25

function toEvent(id: string, data: FirebaseFirestore.DocumentData): TournamentEvent {
  const created = data.createdAt?.toDate?.() as Date | undefined
  return {
    id,
    ownerId: String(data.ownerId ?? ''),
    ownerName: String(data.ownerName ?? ''),
    name: String(data.name ?? ''),
    game: String(data.game ?? ''),
    format: String(data.format ?? ''),
    status: STATUSES.includes(data.status) ? data.status : 'upcoming',
    maxPlayers: Number(data.maxPlayers ?? 0),
    prize: String(data.prize ?? ''),
    startsAt: typeof data.startsAt === 'string' ? data.startsAt : null,
    createdAt: created ? created.toISOString() : '',
  }
}

export async function listEvents(limit = 50): Promise<TournamentEvent[]> {
  if (!isFirebaseConfigured()) return []
  try {
    const snap = await firestore().collection('events').orderBy('createdAt', 'desc').limit(limit).get()
    return snap.docs.map((d) => toEvent(d.id, d.data()))
  } catch (error) {
    console.error('[events] list failed', error)
    return []
  }
}

export async function getEvent(id: string): Promise<TournamentEvent | null> {
  if (!isFirebaseConfigured() || !/^[A-Za-z0-9]{1,64}$/.test(id)) return null
  try {
    const snap = await firestore().collection('events').doc(id).get()
    return snap.exists ? toEvent(snap.id, snap.data() ?? {}) : null
  } catch (error) {
    console.error('[events] get failed', error)
    return null
  }
}

export type EventInput = {
  name: string
  game: string
  format: string
  status: EventStatus
  maxPlayers: number
  prize: string
  startsAt: string | null
}

export function validateEventInput(raw: Record<string, unknown>): EventInput {
  const text = (key: string, max: number, required = true) => {
    const value = typeof raw[key] === 'string' ? (raw[key] as string).trim() : ''
    if (required && !value) throw new HttpError(400, `${key} is required.`)
    if (value.length > max) throw new HttpError(400, `${key} is too long.`)
    return value
  }
  const status = text('status', 20) as EventStatus
  if (!STATUSES.includes(status)) throw new HttpError(400, 'Choose a valid status.')
  const maxPlayers = Number(raw.maxPlayers)
  if (!Number.isInteger(maxPlayers) || maxPlayers < 2 || maxPlayers > 256) {
    throw new HttpError(400, 'Max players must be a whole number from 2 to 256.')
  }
  const startsRaw = text('startsAt', 40, false)
  let startsAt: string | null = null
  if (startsRaw) {
    const date = new Date(startsRaw)
    if (Number.isNaN(date.getTime())) throw new HttpError(400, 'Start time is not a valid date.')
    startsAt = date.toISOString()
  }
  const format = text('format', 40)
  if (!TOURNAMENT_FORMAT_IDS.includes(format)) throw new HttpError(400, 'Choose Team or 1v1 / King of the Hill.')
  return {
    name: text('name', 80),
    game: text('game', 40),
    format,
    status,
    maxPlayers,
    prize: text('prize', 30, false),
    startsAt,
  }
}

export async function createEvent(user: SessionUser, input: EventInput): Promise<string> {
  if (!isFirebaseConfigured()) throw new HttpError(503, 'Firestore is not configured yet.')
  const events = firestore().collection('events')
  const owned = await events.where('ownerId', '==', user.id).count().get()
  if (owned.data().count >= MAX_EVENTS_PER_USER) throw new HttpError(400, 'You have reached the event limit.')
  const ref = await events.add({ ...input, ownerId: user.id, ownerName: user.name, createdAt: new Date() })
  return ref.id
}

/** Throws unless the signed-in user owns the event. */
export async function requireOwnedEvent(user: SessionUser, eventId: string): Promise<TournamentEvent> {
  const event = await getEvent(eventId)
  if (!event) throw new HttpError(404, 'Event not found.')
  if (event.ownerId !== user.id) throw new HttpError(403, 'Only the event organizer can do that.')
  return event
}

export async function setEventStatus(user: SessionUser, eventId: string, status: string): Promise<void> {
  if (!STATUSES.includes(status as EventStatus)) throw new HttpError(400, 'Choose a valid status.')
  await requireOwnedEvent(user, eventId)
  await firestore().collection('events').doc(eventId).update({ status, updatedAt: new Date() })
}
