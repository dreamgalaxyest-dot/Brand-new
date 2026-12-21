import 'server-only'
import { firestore, isFirebaseConfigured } from '@/lib/firebase'
import {
  CATEGORIES,
  OTHER_GAME,
  formatsForGame,
  getCatalogGame,
  getCategory,
  type CategoryId,
} from '@/lib/game-catalog'
import { MATCH_FORMATS, type MatchFormat } from '@/lib/progression'
import { hasStaffRole } from '@/lib/roles'
import { HttpError, type SessionUser } from '@/lib/session'

const ID = /^[A-Za-z0-9]{1,64}$/
const MAX_OPEN_LOUNGES_PER_HOST = 3

/** Firestore document `lounges/{id}`; members live in `lounges/{id}/members/{userId}`. */
export type Lounge = {
  id: string
  name: string
  category: CategoryId
  gameTitle: string
  edition: string
  formats: MatchFormat[]
  description: string
  hostId: string
  hostName: string
  status: 'open' | 'closed'
  playerCount: number
  createdAt: string
}

export type LoungeMember = { userId: string; userName: string; joinedAt: string }

export type CategoryStats = { players: number; lounges: number }

export type LoungeInput = {
  name: string
  category: CategoryId
  gameId: string
  gameTitle: string
  edition: string
  formats: MatchFormat[]
  description: string
}

function fromDoc(id: string, d: FirebaseFirestore.DocumentData): Lounge {
  return {
    id,
    name: String(d.name ?? ''),
    category: getCategory(d.category)?.id ?? 'basketball',
    gameTitle: String(d.gameTitle ?? ''),
    edition: String(d.edition ?? ''),
    formats: Array.isArray(d.formats) ? d.formats.filter((f: string) => MATCH_FORMATS.some((m) => m.id === f)) : [],
    description: String(d.description ?? ''),
    hostId: String(d.hostId ?? ''),
    hostName: String(d.hostName ?? ''),
    status: d.status === 'closed' ? 'closed' : 'open',
    playerCount: Math.max(0, Number(d.playerCount ?? 0)),
    createdAt: d.createdAt?.toDate?.().toISOString() ?? '',
  }
}

/** Open lounges, busiest first. Sorting happens in memory so no composite index is needed. */
export async function listLounges(category?: string): Promise<Lounge[]> {
  if (!isFirebaseConfigured()) return []
  try {
    let query: FirebaseFirestore.Query = firestore().collection('lounges').where('status', '==', 'open')
    if (category) query = query.where('category', '==', category)
    const snap = await query.limit(300).get()
    return snap.docs.map((d) => fromDoc(d.id, d.data())).sort((a, b) => b.playerCount - a.playerCount || b.createdAt.localeCompare(a.createdAt))
  } catch (error) {
    console.error('[lounges] list failed', error)
    return []
  }
}

/** Live active-player and lounge counts for every category, from the lounges' own counters. */
export async function getCategoryStats(): Promise<Record<CategoryId, CategoryStats>> {
  const stats = Object.fromEntries(CATEGORIES.map((c) => [c.id, { players: 0, lounges: 0 }])) as Record<CategoryId, CategoryStats>
  for (const lounge of await listLounges()) {
    stats[lounge.category].players += lounge.playerCount
    stats[lounge.category].lounges += 1
  }
  return stats
}

export async function getLounge(id: string): Promise<Lounge | null> {
  if (!isFirebaseConfigured() || !ID.test(id)) return null
  try {
    const snap = await firestore().collection('lounges').doc(id).get()
    return snap.exists ? fromDoc(snap.id, snap.data() ?? {}) : null
  } catch (error) {
    console.error('[lounges] get failed', error)
    return null
  }
}

export async function getLoungeMembers(id: string, limit = 60): Promise<LoungeMember[]> {
  if (!isFirebaseConfigured() || !ID.test(id)) return []
  try {
    const snap = await firestore().collection('lounges').doc(id).collection('members').limit(limit).get()
    return snap.docs
      .map((d) => ({
        userId: d.id,
        userName: String(d.data().userName ?? ''),
        joinedAt: d.data().joinedAt?.toDate?.().toISOString() ?? '',
      }))
      .sort((a, b) => a.joinedAt.localeCompare(b.joinedAt))
  } catch (error) {
    console.error('[lounges] members failed', error)
    return []
  }
}

export async function isLoungeMember(id: string, userId: string): Promise<boolean> {
  if (!isFirebaseConfigured() || !ID.test(id)) return false
  try {
    return (await firestore().collection('lounges').doc(id).collection('members').doc(userId).get()).exists
  } catch {
    return false
  }
}

export function validateLoungeInput(raw: Record<string, unknown>, formats: string[]): LoungeInput {
  const text = (key: string) => (typeof raw[key] === 'string' ? (raw[key] as string).trim() : '')
  const name = text('name')
  const categoryId = text('category')
  const gameId = text('gameId')
  const edition = text('edition')
  const description = text('description')
  const category = getCategory(categoryId)
  if (!category) throw new HttpError(400, 'Choose a game category.')
  if (name.length < 3 || name.length > 50) throw new HttpError(400, 'Lounge name must be 3-50 characters.')

  let gameTitle: string
  if (gameId === OTHER_GAME) {
    gameTitle = text('gameTitle')
    if (gameTitle.length < 2 || gameTitle.length > 50) throw new HttpError(400, 'Enter the game title (2-50 characters).')
  } else {
    const game = getCatalogGame(gameId)
    if (!game || game.category !== category.id) throw new HttpError(400, 'Choose a game from this category.')
    gameTitle = game.title
  }
  if (edition.length < 1 || edition.length > 40) throw new HttpError(400, 'Enter the edition or version (for example NBA 2K27).')
  if (description.length > 240) throw new HttpError(400, 'Description must be 240 characters or fewer.')

  const allowed = formatsForGame(gameId)
  const unique = [...new Set(formats)] as MatchFormat[]
  if (!unique.length) throw new HttpError(400, 'Pick at least one match format.')
  if (unique.some((f) => !allowed.includes(f))) throw new HttpError(400, 'That game does not support the selected format.')
  return { name, category: category.id, gameId, gameTitle, edition, formats: unique, description }
}

export async function createLounge(user: SessionUser, input: LoungeInput): Promise<string> {
  if (!isFirebaseConfigured()) throw new HttpError(503, 'Firestore is not configured yet.')
  const db = firestore()
  const open = await db.collection('lounges').where('hostId', '==', user.id).where('status', '==', 'open').count().get()
  if (open.data().count >= MAX_OPEN_LOUNGES_PER_HOST) {
    throw new HttpError(400, `You can host up to ${MAX_OPEN_LOUNGES_PER_HOST} open lounges. Close one first.`)
  }
  const ref = db.collection('lounges').doc()
  const now = new Date()
  const batch = db.batch()
  batch.create(ref, {
    name: input.name,
    category: input.category,
    gameTitle: input.gameTitle,
    edition: input.edition,
    formats: input.formats,
    description: input.description,
    hostId: user.id,
    hostName: user.name,
    status: 'open',
    playerCount: 1,
    createdAt: now,
  })
  batch.create(ref.collection('members').doc(user.id), { userName: user.name, joinedAt: now })
  await batch.commit()
  return ref.id
}

export async function joinLounge(user: SessionUser, id: string): Promise<void> {
  if (!isFirebaseConfigured()) throw new HttpError(503, 'Firestore is not configured yet.')
  if (!ID.test(id)) throw new HttpError(400, 'Invalid lounge.')
  const db = firestore()
  const ref = db.collection('lounges').doc(id)
  const memberRef = ref.collection('members').doc(user.id)
  await db.runTransaction(async (tx) => {
    const [loungeSnap, memberSnap] = await Promise.all([tx.get(ref), tx.get(memberRef)])
    if (!loungeSnap.exists) throw new HttpError(404, 'Lounge not found.')
    if (loungeSnap.data()?.status !== 'open') throw new HttpError(400, 'This lounge is closed.')
    if (memberSnap.exists) return
    tx.create(memberRef, { userName: user.name, joinedAt: new Date() })
    tx.update(ref, { playerCount: Number(loungeSnap.data()?.playerCount ?? 0) + 1 })
  })
}

export async function leaveLounge(user: SessionUser, id: string): Promise<void> {
  if (!isFirebaseConfigured()) throw new HttpError(503, 'Firestore is not configured yet.')
  if (!ID.test(id)) throw new HttpError(400, 'Invalid lounge.')
  const db = firestore()
  const ref = db.collection('lounges').doc(id)
  const memberRef = ref.collection('members').doc(user.id)
  await db.runTransaction(async (tx) => {
    const [loungeSnap, memberSnap] = await Promise.all([tx.get(ref), tx.get(memberRef)])
    if (!loungeSnap.exists || !memberSnap.exists) return
    tx.delete(memberRef)
    tx.update(ref, { playerCount: Math.max(0, Number(loungeSnap.data()?.playerCount ?? 1) - 1) })
  })
}

/** Closes a lounge so it drops out of the directory. Hosts and moderation staff only. */
export async function closeLounge(user: SessionUser, id: string): Promise<void> {
  if (!isFirebaseConfigured()) throw new HttpError(503, 'Firestore is not configured yet.')
  if (!ID.test(id)) throw new HttpError(400, 'Invalid lounge.')
  const ref = firestore().collection('lounges').doc(id)
  const snap = await ref.get()
  if (!snap.exists) throw new HttpError(404, 'Lounge not found.')
  if (snap.data()?.hostId !== user.id && !(await hasStaffRole(user, 'moderation'))) {
    throw new HttpError(403, 'Only the host or moderators can close this lounge.')
  }
  await ref.update({ status: 'closed', closedAt: new Date() })
}
