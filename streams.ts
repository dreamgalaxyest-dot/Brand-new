import 'server-only'
import { firestore, isFirebaseConfigured } from '@/lib/firebase'
import { getEvent } from '@/lib/events'
import { HttpError, type SessionUser } from '@/lib/session'
import {
  PLATFORM_LABELS,
  STREAM_PLATFORMS,
  isValidSource,
  parseStreamUrl,
  type StreamKind,
  type StreamPlatform,
} from '@/lib/stream-embed'

/** Firestore document `streams/{id}`. */
export type StreamItem = {
  id: string
  ownerId: string
  ownerName: string
  title: string
  platform: StreamPlatform
  kind: StreamKind
  externalId: string
  eventId: string | null
  createdAt: string
}

const MAX_STREAMS_PER_USER = 10

export async function listStreams(limit = 24): Promise<StreamItem[]> {
  if (!isFirebaseConfigured()) return []
  try {
    const snap = await firestore().collection('streams').orderBy('createdAt', 'desc').limit(limit).get()
    const items: StreamItem[] = []
    for (const doc of snap.docs) {
      const d = doc.data()
      const source = { platform: d.platform, kind: d.kind, externalId: String(d.externalId ?? '') }
      if (!STREAM_PLATFORMS.includes(source.platform) || !isValidSource(source)) continue
      items.push({
        id: doc.id,
        ownerId: String(d.ownerId ?? ''),
        ownerName: String(d.ownerName ?? ''),
        title: String(d.title ?? ''),
        ...source,
        eventId: typeof d.eventId === 'string' ? d.eventId : null,
        createdAt: d.createdAt?.toDate?.().toISOString() ?? '',
      })
    }
    return items
  } catch (error) {
    console.error('[streams] list failed', error)
    return []
  }
}

export async function addStream(
  user: SessionUser,
  input: { url: string; title: string; eventId: string },
): Promise<void> {
  if (!isFirebaseConfigured()) throw new HttpError(503, 'Firestore is not configured yet.')
  const parsed = parseStreamUrl(input.url)
  if ('error' in parsed) throw new HttpError(400, parsed.error)
  const { source } = parsed

  const title = input.title.trim().slice(0, 80) || `${PLATFORM_LABELS[source.platform]} · ${source.externalId}`
  let eventId: string | null = null
  if (input.eventId) {
    if (!(await getEvent(input.eventId))) throw new HttpError(400, 'That event no longer exists.')
    eventId = input.eventId
  }

  const streams = firestore().collection('streams')
  const owned = await streams.where('ownerId', '==', user.id).count().get()
  if (owned.data().count >= MAX_STREAMS_PER_USER) {
    throw new HttpError(400, `You can keep up to ${MAX_STREAMS_PER_USER} streams. Remove one first.`)
  }
  await streams.add({ ...source, title, eventId, ownerId: user.id, ownerName: user.name, createdAt: new Date() })
}

export async function removeStream(user: SessionUser, id: string): Promise<void> {
  if (!isFirebaseConfigured()) throw new HttpError(503, 'Firestore is not configured yet.')
  if (!/^[A-Za-z0-9]{1,64}$/.test(id)) throw new HttpError(400, 'Invalid stream.')
  const ref = firestore().collection('streams').doc(id)
  const snap = await ref.get()
  if (!snap.exists) return
  if (snap.data()?.ownerId !== user.id) throw new HttpError(403, 'You can only remove your own streams.')
  await ref.delete()
}
