import 'server-only'
import { firestore, isFirebaseConfigured } from '@/lib/firebase'
import { PLATFORMS, getCategory, type CategoryId, type Platform } from '@/lib/game-catalog'
import { HttpError, type SessionUser } from '@/lib/session'

const ID = /^[A-Za-z0-9]{1,64}$/
const GAMERTAG = /^[A-Za-z0-9 _.#-]{2,32}$/
const SQUAD_NAME = /^[A-Za-z0-9 _.-]{3,30}$/
export const MAX_SQUAD_SIZE = 8
export const MAX_SQUADS_PER_PLAYER = 3

export type SquadMember = { userId: string; userName: string; platform: Platform; gamertag: string }

/** Firestore document `squads/{id}`; applications live in `squads/{id}/requests/{applicantId}`. */
export type Squad = {
  id: string
  name: string
  category: CategoryId | null
  description: string
  open: boolean
  maxSize: number
  leaderId: string
  members: SquadMember[]
  createdAt: string
}

export type RequestStatus = 'pending' | 'accepted' | 'declined'

export type SquadRequest = {
  userId: string
  userName: string
  platform: Platform
  gamertag: string
  message: string
  status: RequestStatus
  /** Squad members who have clicked Accept. Admission requires every current member. */
  approvals: string[]
  declinedBy: string | null
  createdAt: string
}

export type SquadInput = {
  name: string
  category: CategoryId | null
  description: string
  maxSize: number
  open: boolean
  platform: Platform
  gamertag: string
}

export type JoinInput = { platform: Platform; gamertag: string; message: string }

const isPlatform = (value: string): value is Platform => PLATFORMS.some((p) => p.id === value)

function parseMember(m: FirebaseFirestore.DocumentData): SquadMember {
  return {
    userId: String(m.userId ?? ''),
    userName: String(m.userName ?? ''),
    platform: isPlatform(m.platform) ? m.platform : 'steam',
    gamertag: String(m.gamertag ?? ''),
  }
}

function fromDoc(id: string, d: FirebaseFirestore.DocumentData): Squad {
  return {
    id,
    name: String(d.name ?? ''),
    category: getCategory(d.category)?.id ?? null,
    description: String(d.description ?? ''),
    open: d.open !== false,
    maxSize: Math.min(MAX_SQUAD_SIZE, Math.max(2, Number(d.maxSize ?? 4))),
    leaderId: String(d.leaderId ?? ''),
    members: Array.isArray(d.members) ? d.members.map(parseMember) : [],
    createdAt: d.createdAt?.toDate?.().toISOString() ?? '',
  }
}

function requestFromDoc(id: string, d: FirebaseFirestore.DocumentData): SquadRequest {
  return {
    userId: id,
    userName: String(d.userName ?? ''),
    platform: isPlatform(d.platform) ? d.platform : 'steam',
    gamertag: String(d.gamertag ?? ''),
    message: String(d.message ?? ''),
    status: d.status === 'accepted' || d.status === 'declined' ? d.status : 'pending',
    approvals: Array.isArray(d.approvals) ? d.approvals.map(String) : [],
    declinedBy: d.declinedBy ? String(d.declinedBy) : null,
    createdAt: d.createdAt?.toDate?.().toISOString() ?? '',
  }
}

export async function listSquads(category?: string, limit = 60): Promise<Squad[]> {
  if (!isFirebaseConfigured()) return []
  try {
    let query: FirebaseFirestore.Query = firestore().collection('squads')
    if (category) query = query.where('category', '==', category)
    const snap = await query.limit(limit).get()
    return snap.docs.map((d) => fromDoc(d.id, d.data())).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  } catch (error) {
    console.error('[squads] list failed', error)
    return []
  }
}

export async function listMySquads(userId: string): Promise<Squad[]> {
  if (!isFirebaseConfigured()) return []
  try {
    const snap = await firestore().collection('squads').where('memberIds', 'array-contains', userId).limit(10).get()
    return snap.docs.map((d) => fromDoc(d.id, d.data()))
  } catch (error) {
    console.error('[squads] my squads failed', error)
    return []
  }
}

export async function getSquad(id: string): Promise<Squad | null> {
  if (!isFirebaseConfigured() || !ID.test(id)) return null
  try {
    const snap = await firestore().collection('squads').doc(id).get()
    return snap.exists ? fromDoc(snap.id, snap.data() ?? {}) : null
  } catch (error) {
    console.error('[squads] get failed', error)
    return null
  }
}

export async function listSquadRequests(squadId: string): Promise<SquadRequest[]> {
  if (!isFirebaseConfigured() || !ID.test(squadId)) return []
  try {
    const snap = await firestore().collection('squads').doc(squadId).collection('requests').limit(50).get()
    return snap.docs.map((d) => requestFromDoc(d.id, d.data())).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  } catch (error) {
    console.error('[squads] requests failed', error)
    return []
  }
}

/** Number of pending applications for each squad, for the "needs your vote" badges. */
export async function countPendingRequests(squadIds: string[]): Promise<Record<string, number>> {
  const counts: Record<string, number> = {}
  if (!squadIds.length || !isFirebaseConfigured()) return counts
  try {
    const db = firestore()
    await Promise.all(
      squadIds.map(async (id) => {
        const result = await db.collection('squads').doc(id).collection('requests').where('status', '==', 'pending').count().get()
        counts[id] = result.data().count
      }),
    )
  } catch (error) {
    console.error('[squads] pending count failed', error)
  }
  return counts
}

function readGamertag(raw: Record<string, unknown>) {
  const text = (key: string) => (typeof raw[key] === 'string' ? (raw[key] as string).trim() : '')
  const platform = text('platform')
  const gamertag = text('gamertag')
  if (!isPlatform(platform)) throw new HttpError(400, 'Choose PlayStation, Xbox or Steam / PC.')
  if (!GAMERTAG.test(gamertag)) throw new HttpError(400, 'Gamertag must be 2-32 letters, numbers, spaces or _ . # -')
  return { platform, gamertag }
}

export function validateSquadInput(raw: Record<string, unknown>): SquadInput {
  const text = (key: string) => (typeof raw[key] === 'string' ? (raw[key] as string).trim() : '')
  const name = text('name')
  const categoryRaw = text('category')
  const description = text('description')
  const maxSize = Number(text('maxSize') || 4)
  if (!SQUAD_NAME.test(name)) throw new HttpError(400, 'Squad name must be 3-30 letters, numbers, spaces, _ . or -')
  if (categoryRaw && !getCategory(categoryRaw)) throw new HttpError(400, 'Choose a listed category.')
  if (description.length > 200) throw new HttpError(400, 'Description must be 200 characters or fewer.')
  if (!Number.isInteger(maxSize) || maxSize < 2 || maxSize > MAX_SQUAD_SIZE) {
    throw new HttpError(400, `Squads hold 2-${MAX_SQUAD_SIZE} players.`)
  }
  return {
    name,
    category: (categoryRaw as CategoryId) || null,
    description,
    maxSize,
    open: text('open') !== 'closed',
    ...readGamertag(raw),
  }
}

export function validateJoinInput(raw: Record<string, unknown>): JoinInput {
  const message = typeof raw.message === 'string' ? raw.message.trim() : ''
  if (message.length > 200) throw new HttpError(400, 'Message must be 200 characters or fewer.')
  return { ...readGamertag(raw), message }
}

export async function createSquad(user: SessionUser, input: SquadInput): Promise<string> {
  if (!isFirebaseConfigured()) throw new HttpError(503, 'Firestore is not configured yet.')
  const db = firestore()
  const ref = db.collection('squads').doc()
  const nameRef = db.collection('squadNames').doc(input.name.toLowerCase().replace(/\s+/g, ' '))
  const mine = db.collection('squads').where('memberIds', 'array-contains', user.id)
  await db.runTransaction(async (tx) => {
    const [nameSnap, mineSnap] = await Promise.all([tx.get(nameRef), tx.get(mine)])
    if (nameSnap.exists) throw new HttpError(409, 'A squad with that name already exists.')
    if (mineSnap.size >= MAX_SQUADS_PER_PLAYER) {
      throw new HttpError(400, `You can be in up to ${MAX_SQUADS_PER_PLAYER} squads. Leave one first.`)
    }
    const member: SquadMember = { userId: user.id, userName: user.name, platform: input.platform, gamertag: input.gamertag }
    tx.create(nameRef, { squadId: ref.id })
    tx.create(ref, {
      name: input.name,
      category: input.category,
      description: input.description,
      open: input.open,
      maxSize: input.maxSize,
      leaderId: user.id,
      members: [member],
      memberIds: [user.id],
      createdAt: new Date(),
    })
  })
  return ref.id
}

export async function requestToJoin(user: SessionUser, squadId: string, input: JoinInput): Promise<void> {
  if (!isFirebaseConfigured()) throw new HttpError(503, 'Firestore is not configured yet.')
  if (!ID.test(squadId)) throw new HttpError(400, 'Invalid squad.')
  const db = firestore()
  const squadRef = db.collection('squads').doc(squadId)
  const requestRef = squadRef.collection('requests').doc(user.id)
  await db.runTransaction(async (tx) => {
    const [squadSnap, requestSnap] = await Promise.all([tx.get(squadRef), tx.get(requestRef)])
    if (!squadSnap.exists) throw new HttpError(404, 'Squad not found.')
    const squad = fromDoc(squadSnap.id, squadSnap.data() ?? {})
    if (!squad.open) throw new HttpError(400, 'This squad is not accepting requests.')
    if (squad.members.some((m) => m.userId === user.id)) throw new HttpError(400, 'You are already on this squad.')
    if (squad.members.length >= squad.maxSize) throw new HttpError(400, 'This squad is full.')
    if (requestSnap.exists && requestSnap.data()?.status === 'pending') {
      throw new HttpError(400, 'You already have a pending request for this squad.')
    }
    tx.set(requestRef, {
      userName: user.name,
      platform: input.platform,
      gamertag: input.gamertag,
      message: input.message,
      status: 'pending',
      approvals: [],
      declinedBy: null,
      createdAt: new Date(),
    })
  })
}

/**
 * Records one member's vote on an application. The rule is unanimous: a single decline rejects the
 * applicant immediately, and the applicant is admitted only when every current member has accepted.
 */
export async function voteOnRequest(user: SessionUser, squadId: string, applicantId: string, accept: boolean): Promise<void> {
  if (!isFirebaseConfigured()) throw new HttpError(503, 'Firestore is not configured yet.')
  if (!ID.test(squadId) || !ID.test(applicantId)) throw new HttpError(400, 'Invalid request.')
  const db = firestore()
  const squadRef = db.collection('squads').doc(squadId)
  const requestRef = squadRef.collection('requests').doc(applicantId)
  const applicantSquads = db.collection('squads').where('memberIds', 'array-contains', applicantId)
  await db.runTransaction(async (tx) => {
    const [squadSnap, requestSnap, applicantSquadsSnap] = await Promise.all([tx.get(squadRef), tx.get(requestRef), tx.get(applicantSquads)])
    if (!squadSnap.exists || !requestSnap.exists) throw new HttpError(404, 'Request not found.')
    const squad = fromDoc(squadSnap.id, squadSnap.data() ?? {})
    const request = requestFromDoc(requestSnap.id, requestSnap.data() ?? {})
    if (!squad.members.some((m) => m.userId === user.id)) throw new HttpError(403, 'Only squad members can vote on requests.')
    if (request.status !== 'pending') throw new HttpError(400, 'This request has already been decided.')
    if (request.approvals.includes(user.id)) throw new HttpError(400, 'You have already voted on this request.')

    if (!accept) {
      tx.update(requestRef, { status: 'declined', declinedBy: user.id, decidedAt: new Date() })
      return
    }
    const approvals = [...request.approvals, user.id]
    const unanimous = squad.members.every((m) => approvals.includes(m.userId))
    if (!unanimous) {
      tx.update(requestRef, { approvals })
      return
    }
    if (squad.members.length >= squad.maxSize) throw new HttpError(400, 'The squad is full.')
    if (applicantSquadsSnap.size >= MAX_SQUADS_PER_PLAYER) {
      tx.update(requestRef, { status: 'declined', declinedBy: null, decidedAt: new Date() })
      return
    }
    const members: SquadMember[] = [
      ...squad.members,
      { userId: applicantId, userName: request.userName, platform: request.platform, gamertag: request.gamertag },
    ]
    tx.update(squadRef, { members, memberIds: members.map((m) => m.userId) })
    tx.update(requestRef, { status: 'accepted', approvals, decidedAt: new Date() })
  })
}

/** An applicant can withdraw their own pending request. */
export async function cancelRequest(user: SessionUser, squadId: string): Promise<void> {
  if (!isFirebaseConfigured()) throw new HttpError(503, 'Firestore is not configured yet.')
  if (!ID.test(squadId)) throw new HttpError(400, 'Invalid squad.')
  const ref = firestore().collection('squads').doc(squadId).collection('requests').doc(user.id)
  const snap = await ref.get()
  if (snap.exists && snap.data()?.status === 'pending') await ref.delete()
}

export async function setSquadOpen(user: SessionUser, squadId: string, open: boolean): Promise<void> {
  if (!isFirebaseConfigured()) throw new HttpError(503, 'Firestore is not configured yet.')
  if (!ID.test(squadId)) throw new HttpError(400, 'Invalid squad.')
  const ref = firestore().collection('squads').doc(squadId)
  const snap = await ref.get()
  if (!snap.exists) throw new HttpError(404, 'Squad not found.')
  if (snap.data()?.leaderId !== user.id) throw new HttpError(403, 'Only the squad leader can change this.')
  await ref.update({ open })
}

/**
 * Leaves a squad. Leadership passes to the longest-standing member, and the last member out
 * disbands the squad and frees its name. Pending applications that every remaining member has
 * already accepted are admitted, so a departure never strands a fully approved applicant.
 */
export async function leaveSquad(user: SessionUser, squadId: string): Promise<void> {
  if (!isFirebaseConfigured()) throw new HttpError(503, 'Firestore is not configured yet.')
  if (!ID.test(squadId)) throw new HttpError(400, 'Invalid squad.')
  const db = firestore()
  const squadRef = db.collection('squads').doc(squadId)
  const pendingQuery = squadRef.collection('requests').where('status', '==', 'pending')
  await db.runTransaction(async (tx) => {
    const [squadSnap, pendingSnap] = await Promise.all([tx.get(squadRef), tx.get(pendingQuery)])
    if (!squadSnap.exists) return
    const squad = fromDoc(squadSnap.id, squadSnap.data() ?? {})
    if (!squad.members.some((m) => m.userId === user.id)) return
    const remaining = squad.members.filter((m) => m.userId !== user.id)
    if (!remaining.length) {
      pendingSnap.docs.forEach((d) => tx.delete(d.ref))
      tx.delete(db.collection('squadNames').doc(squad.name.toLowerCase().replace(/\s+/g, ' ')))
      tx.delete(squadRef)
      return
    }
    const admitted: SquadMember[] = []
    const requests = pendingSnap.docs.map((d) => requestFromDoc(d.id, d.data())).sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    for (const request of requests) {
      const everyone = [...remaining, ...admitted]
      const approved = everyone.every((m) => request.approvals.includes(m.userId))
      if (approved && everyone.length < squad.maxSize) {
        admitted.push({ userId: request.userId, userName: request.userName, platform: request.platform, gamertag: request.gamertag })
        tx.update(squadRef.collection('requests').doc(request.userId), { status: 'accepted', decidedAt: new Date() })
      }
    }
    const members = [...remaining, ...admitted]
    tx.update(squadRef, {
      members,
      memberIds: members.map((m) => m.userId),
      leaderId: squad.leaderId === user.id ? remaining[0].userId : squad.leaderId,
    })
  })
}
