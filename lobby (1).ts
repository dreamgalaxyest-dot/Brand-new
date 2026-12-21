import 'server-only'
import { firestore, isFirebaseConfigured } from '@/lib/firebase'
import { assertNotLocked } from '@/lib/account-lock'
import { logAudit } from '@/lib/audit'
import { pool } from '@/lib/db'
import { assertIdentityVerified } from '@/lib/identity'
import { createNotifications, type NewNotification } from '@/lib/notifications'
import { creditPointsInTx } from '@/lib/points'
import { srPointsFor } from '@/lib/progression'
import { listStaff } from '@/lib/roles'
import { HttpError, isAdmin, type SessionUser } from '@/lib/session'
import { parseStreamUrl } from '@/lib/stream-embed'
import {
  ACTIVE_AUTO_STATUSES,
  autoMatchFromDoc,
  type AutoMatch,
  type LobbyFormat,
  type LobbyMember,
  type LobbyStream,
} from '@/lib/queue'

const db = () => firestore()
const matches = () => db().collection('autoMatches')
const stateOf = (userId: string) => db().collection('playerState').doc(userId)

export const LOBBY_FORMATS: { id: LobbyFormat; label: string }[] = [
  { id: 'team', label: 'Team' },
  { id: '1v1', label: '1v1' },
  { id: 'koth', label: 'King of the Hill' },
]
const TEAM_SIDE_LIMIT = 5
const BR_PARTICIPATION = 5

const sideLimit = (format: LobbyFormat) => (format === 'team' ? TEAM_SIDE_LIMIT : 1)

function cleanId(id: string): string {
  if (!/^[A-Za-z0-9]{1,64}$/.test(id)) throw new HttpError(404, 'Lobby not found.')
  return id
}

function cleanText(value: unknown, max: number): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : ''
}

/** Lobby streams are limited to YouTube and Twitch, and only the validated platform + id is stored. */
export function toLobbyStream(raw: unknown): LobbyStream {
  const parsed = parseStreamUrl(typeof raw === 'string' ? raw : '')
  if ('error' in parsed) throw new HttpError(400, parsed.error)
  const { platform, kind, externalId } = parsed.source
  if (platform !== 'youtube' && platform !== 'twitch') throw new HttpError(400, 'Go Live supports YouTube and Twitch links only.')
  const url =
    platform === 'twitch'
      ? kind === 'channel'
        ? `https://www.twitch.tv/${externalId}`
        : `https://www.twitch.tv/videos/${externalId}`
      : kind === 'channel'
        ? `https://www.youtube.com/channel/${externalId}`
        : `https://www.youtube.com/watch?v=${externalId}`
  return { platform, kind, externalId, url }
}

function parseFormat(raw: unknown): LobbyFormat {
  if (raw === 'team' || raw === '1v1' || raw === 'koth') return raw
  throw new HttpError(400, 'Choose Team, 1v1 or King of the Hill.')
}

async function activeMatchOf(tx: FirebaseFirestore.Transaction, userId: string): Promise<string | null> {
  const state = await tx.get(stateOf(userId))
  const id = state.data()?.matchId
  if (typeof id !== 'string') return null
  const snap = await tx.get(matches().doc(id))
  return snap.exists && ACTIVE_AUTO_STATUSES.includes(snap.data()?.status) ? id : null
}

/** Admins and moderators who should review submitted results. */
async function adminRecipientIds(): Promise<string[]> {
  const ids = new Set<string>()
  try {
    for (const member of await listStaff()) {
      if (member.roles.includes('super') || member.roles.includes('moderation')) ids.add(member.userId)
    }
    const emails = (process.env.ADMIN_EMAILS ?? '')
      .split(',')
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean)
    if (emails.length) {
      const { rows } = await pool.query('SELECT id FROM "user" WHERE lower(email) = ANY($1)', [emails])
      for (const row of rows) ids.add(String(row.id))
    }
  } catch (error) {
    console.error('[lobby] admin recipients failed', error)
  }
  return [...ids]
}

export type SetupInput = { format?: unknown; game?: unknown; notForFame?: unknown; streamUrl?: unknown }

function applySetup(input: SetupInput, current: { format: LobbyFormat; game: string; notForFame: boolean; stream: LobbyStream | null }) {
  const next = { ...current }
  if (input.format !== undefined) next.format = parseFormat(input.format)
  if (input.game !== undefined) next.game = cleanText(input.game, 60)
  if (input.notForFame !== undefined) next.notForFame = input.notForFame === true
  if (typeof input.streamUrl === 'string') next.stream = input.streamUrl.trim() ? toLobbyStream(input.streamUrl) : null
  return next
}

/** Go Live: the host opens a lobby anyone can request to join, optionally already attached to a stream. */
export async function createOpenLobby(user: SessionUser, input: SetupInput): Promise<string> {
  if (!isFirebaseConfigured()) throw new HttpError(503, 'Firestore is not configured yet.')
  await assertNotLocked(user.id)
  await assertIdentityVerified(user.id)
  const setup = applySetup(input, { format: '1v1', game: '', notForFame: false, stream: null })

  const ref = matches().doc()
  await db().runTransaction(async (tx) => {
    if (await activeMatchOf(tx, user.id)) throw new HttpError(409, 'Finish or leave your current match first.')
    const now = new Date()
    tx.create(ref, {
      mode: setup.format === 'team' ? 'team' : 'duel',
      region: '',
      status: 'matched',
      hostId: user.id,
      format: setup.format,
      game: setup.game,
      notForFame: setup.notForFame,
      open: true,
      stream: setup.stream,
      resultStatus: 'none',
      members: [{ id: user.id, name: user.name, side: 'A', state: 'admitted' }],
      players: [{ id: user.id, name: user.name }],
      playerIds: [user.id],
      createdAt: now,
    })
    tx.set(stateOf(user.id), { matchId: ref.id, updatedAt: now })
  })
  return ref.id
}

type Mutation = (match: AutoMatch, tx: FirebaseFirestore.Transaction) => { update: Record<string, unknown>; notify?: NewNotification[]; clearFor?: string[]; setFor?: string[] } | void

/** Loads the lobby inside a transaction, runs the rule, and writes back the members/players arrays consistently. */
async function mutate(id: string, run: Mutation, preload?: (tx: FirebaseFirestore.Transaction) => Promise<void>) {
  if (!isFirebaseConfigured()) throw new HttpError(503, 'Firestore is not configured yet.')
  const ref = matches().doc(cleanId(id))
  const outcome = await db().runTransaction(async (tx) => {
    const snap = await tx.get(ref)
    if (!snap.exists) throw new HttpError(404, 'Lobby not found.')
    if (preload) await preload(tx)
    const match = autoMatchFromDoc(snap.id, snap.data() ?? {})
    const result = run(match, tx)
    if (!result) return { notify: [] as NewNotification[], match }
    tx.update(ref, result.update as FirebaseFirestore.UpdateData<FirebaseFirestore.DocumentData>)
    const now = new Date()
    for (const userId of result.setFor ?? []) tx.set(stateOf(userId), { matchId: ref.id, updatedAt: now })
    for (const userId of result.clearFor ?? []) tx.delete(stateOf(userId))
    return { notify: result.notify ?? [], match }
  })
  await createNotifications(outcome.notify)
  return outcome.match
}

function membersToDoc(members: LobbyMember[]) {
  const admitted = members.filter((m) => m.state === 'admitted')
  return {
    members,
    players: admitted.map((m) => ({ id: m.id, name: m.name })),
    playerIds: admitted.map((m) => m.id),
  }
}

const lobbyLink = (id: string) => `/matchmaking/lobby/${id}`

export async function updateSetup(user: SessionUser, id: string, input: SetupInput) {
  return mutate(id, (match) => {
    if (match.hostId !== user.id) throw new HttpError(403, 'Only the host can change the match setup.')
    if (match.status !== 'matched') throw new HttpError(409, 'The match has already started.')
    const next = applySetup(input, match)
    if (next.format !== 'team' && next.format !== match.format) {
      // Shrinking to a one-per-side format: keep the first admitted player on each side, move the rest back to pending.
      const kept: Record<string, boolean> = { A: false, B: false }
      const members = match.members.map((m) => {
        if (m.state !== 'admitted' || !m.side || m.id === match.hostId) {
          if (m.id === match.hostId && m.side) kept[m.side] = true
          return m
        }
        if (kept[m.side]) return { ...m, state: 'pending' as const }
        kept[m.side] = true
        return m
      })
      return { update: { format: next.format, mode: 'duel', game: next.game, notForFame: next.notForFame, stream: next.stream, ...membersToDoc(members) } }
    }
    return {
      update: {
        format: next.format,
        mode: next.format === 'team' ? 'team' : 'duel',
        game: next.game,
        notForFame: next.notForFame,
        stream: next.stream,
      },
    }
  })
}

/** Chooses a side and asks the host to admit the player. Invited (auto-matched) players and open-lobby visitors both use this. */
export async function joinLobby(user: SessionUser, id: string, side: unknown) {
  if (side !== 'A' && side !== 'B') throw new HttpError(400, 'Pick a side to join.')
  await assertNotLocked(user.id)
  await assertIdentityVerified(user.id)
  return mutate(
    id,
    (match) => {
      if (match.status !== 'matched') throw new HttpError(409, 'This match is no longer accepting players.')
      const existing = match.members.find((m) => m.id === user.id)
      if (!existing && !match.open) throw new HttpError(403, 'This lobby is invite-only.')
      if (existing?.state === 'admitted') throw new HttpError(409, 'You are already in this match.')
      if (!existing && match.members.length >= TEAM_SIDE_LIMIT * 2) throw new HttpError(409, 'This lobby is full.')
      const members: LobbyMember[] = existing
        ? match.members.map((m) => (m.id === user.id ? { ...m, side, state: 'pending' } : m))
        : [...match.members, { id: user.id, name: user.name, side, state: 'pending' }]
      return {
        update: { members },
        notify: [
          {
            userId: match.hostId,
            type: 'match_invite',
            title: 'Player wants to join',
            message: `${user.name} picked side ${side} and is waiting to be admitted.`,
            link: lobbyLink(match.id),
          },
        ],
      }
    },
    async (tx) => {
      if (await activeMatchOf(tx, user.id)) {
        const own = await tx.get(matches().doc(cleanId(id)))
        const inThis = own.exists && Array.isArray(own.data()?.members) && own.data()?.members.some((m: { id: string }) => m.id === user.id)
        if (!inThis) throw new HttpError(409, 'Finish or leave your current match first.')
      }
    },
  )
}

type AdmitTarget = string | 'all'

/** Host admits one pending player or everyone. The match starts instantly once nobody is left waiting. */
export async function admitPlayers(user: SessionUser, id: string, target: AdmitTarget) {
  return mutate(id, (match, tx) => {
    if (match.hostId !== user.id) throw new HttpError(403, 'Only the host can admit players.')
    if (match.status !== 'matched') throw new HttpError(409, 'The match has already started.')
    const limit = sideLimit(match.format)
    const members = match.members.map((m) => ({ ...m }))
    const admittedNow: LobbyMember[] = []
    for (const m of members) {
      if (m.state !== 'pending' || !m.side) continue
      if (target !== 'all' && m.id !== target) continue
      const onSide = members.filter((x) => x.state === 'admitted' && x.side === m.side).length
      if (onSide >= limit) {
        if (target !== 'all') throw new HttpError(409, `Side ${m.side} is full for this format.`)
        continue
      }
      m.state = 'admitted'
      admittedNow.push(m)
    }
    if (!admittedNow.length) throw new HttpError(409, 'Nobody is waiting to be admitted.')

    const notify: NewNotification[] = admittedNow.map((m) => ({
      userId: m.id,
      type: 'match_invite',
      title: 'You are in',
      message: 'The host admitted you. Get ready for the match.',
      link: lobbyLink(match.id),
    }))
    const update: Record<string, unknown> = { ...membersToDoc(members) }
    const setFor = admittedNow.map((m) => m.id)

    const waiting = members.some((m) => m.state === 'pending' || m.state === 'invited')
    const sidesFilled = (['A', 'B'] as const).every((s) => members.some((m) => m.state === 'admitted' && m.side === s))
    const streamReady = !match.notForFame || !!match.stream
    if (!waiting && sidesFilled && streamReady) {
      update.status = 'live'
      update.startedAt = new Date()
      for (const m of members.filter((x) => x.state === 'admitted')) {
        notify.push({
          userId: m.id,
          type: 'match_status',
          title: 'Match started',
          message: match.stream ? `Join the host's ${match.stream.platform === 'twitch' ? 'Twitch' : 'YouTube'} stream now.` : 'The match is live.',
          link: lobbyLink(match.id),
        })
      }
    }
    void tx
    return { update, notify, setFor }
  })
}

export async function rejectPlayer(user: SessionUser, id: string, targetId: string) {
  return mutate(id, (match) => {
    if (match.hostId !== user.id) throw new HttpError(403, 'Only the host can remove players.')
    if (match.status !== 'matched') throw new HttpError(409, 'The match has already started.')
    if (targetId === match.hostId) throw new HttpError(400, 'The host cannot be removed.')
    const target = match.members.find((m) => m.id === targetId)
    if (!target) throw new HttpError(404, 'Player is not in this lobby.')
    const members = match.members.filter((m) => m.id !== targetId)
    return {
      update: membersToDoc(members),
      clearFor: [targetId],
      notify: [{ userId: targetId, type: 'match_status', title: 'Removed from lobby', message: 'The host removed you from the match lobby.', link: null }],
    }
  })
}

/** Host can launch as soon as both sides have an admitted player, ignoring anyone still waiting. */
export async function startLobby(user: SessionUser, id: string) {
  return mutate(id, (match) => {
    if (match.hostId !== user.id) throw new HttpError(403, 'Only the host can start the match.')
    if (match.status !== 'matched') throw new HttpError(409, 'The match has already started.')
    if (!match.game) throw new HttpError(400, 'Pick the game before starting.')
    if (match.notForFame && !match.stream) throw new HttpError(400, 'Connect the live stream before starting a Not for Fame match.')
    const admitted = match.members.filter((m) => m.state === 'admitted')
    const sidesFilled = (['A', 'B'] as const).every((s) => admitted.some((m) => m.side === s))
    if (!sidesFilled) throw new HttpError(400, 'Both sides need at least one admitted player.')
    const members = match.members.filter((m) => m.state === 'admitted')
    const dropped = match.members.filter((m) => m.state !== 'admitted').map((m) => m.id)
    return {
      update: { status: 'live', startedAt: new Date(), ...membersToDoc(members) },
      clearFor: dropped,
      notify: admitted.map((m) => ({
        userId: m.id,
        type: 'match_status' as const,
        title: 'Match started',
        message: match.stream ? `Join the host's ${match.stream.platform === 'twitch' ? 'Twitch' : 'YouTube'} stream now.` : 'The match is live.',
        link: lobbyLink(match.id),
      })),
    }
  })
}

/** Non-hosts leave; when the host leaves a lobby that has not started, the lobby is cancelled for everyone. */
export async function leaveLobby(user: SessionUser, id: string) {
  return mutate(id, (match) => {
    if (match.status !== 'matched') throw new HttpError(409, 'The match has already started. Submit the result instead.')
    const me = match.members.find((m) => m.id === user.id)
    if (!me) throw new HttpError(403, 'You are not in this lobby.')
    if (match.hostId === user.id) {
      const others = match.members.filter((m) => m.id !== user.id)
      return {
        update: { status: 'cancelled', cancelledAt: new Date() },
        clearFor: match.members.map((m) => m.id),
        notify: others.map((m) => ({
          userId: m.id,
          type: 'match_status' as const,
          title: 'Lobby closed',
          message: `${user.name} closed the match lobby.`,
          link: null,
        })),
      }
    }
    return {
      update: membersToDoc(match.members.filter((m) => m.id !== user.id)),
      clearFor: [user.id],
      notify: [{ userId: match.hostId, type: 'match_status', title: 'Player left', message: `${user.name} left the lobby.`, link: lobbyLink(match.id) }],
    }
  })
}

export type ResultInput = { winnerSide: unknown; scoreA?: unknown; scoreB?: unknown; note?: unknown }

const score = (value: unknown) => {
  const n = Number(value)
  return Number.isFinite(n) && n >= 0 && n <= 9999 ? Math.floor(n) : null
}

/** Any admitted participant logs the outcome; the match moves to `complete` and an admin is notified to verify it. */
export async function submitResult(user: SessionUser, id: string, input: ResultInput) {
  if (input.winnerSide !== 'A' && input.winnerSide !== 'B') throw new HttpError(400, 'Pick the winning side.')
  const winnerSide = input.winnerSide
  const scoreA = score(input.scoreA)
  const scoreB = score(input.scoreB)
  const note = cleanText(input.note, 500)
  const ref = matches().doc(cleanId(id))

  const match = await mutate(id, (m, tx) => {
    const me = m.members.find((x) => x.id === user.id && x.state === 'admitted')
    if (!me) throw new HttpError(403, 'Only players in this match can submit the result.')
    if (m.status !== 'live' && m.status !== 'complete') throw new HttpError(409, 'The match has not started yet.')
    if (m.resultStatus === 'verified') throw new HttpError(409, 'This result has already been verified by an admin.')
    tx.set(ref.collection('reports').doc(user.id), {
      userId: user.id,
      name: user.name,
      side: me.side,
      winnerSide,
      scoreA,
      scoreB,
      note,
      submittedAt: new Date(),
    })
    return {
      update: { status: 'complete', resultStatus: 'submitted', winnerSide, scoreA, scoreB, resultNote: note, resultBy: user.id, completedAt: new Date() },
      clearFor: m.members.filter((x) => x.state === 'admitted').map((x) => x.id),
    }
  })

  const admins = await adminRecipientIds()
  await createNotifications(
    admins.map((userId) => ({
      userId,
      type: 'system' as const,
      title: 'Match result awaiting review',
      message: `${user.name} submitted a result${match.game ? ` for ${match.game}` : ''}. Verify and finalize it.`,
      link: '/admin/results',
    })),
  )
  return match
}

export type ResultReport = { userId: string; name: string; side: 'A' | 'B' | null; winnerSide: 'A' | 'B'; scoreA: number | null; scoreB: number | null; note: string; submittedAt: string }
export type PendingResult = { match: AutoMatch; scoreA: number | null; scoreB: number | null; note: string; reports: ResultReport[] }

export async function listResultsForReview(status: 'submitted' | 'verified' | 'rejected' = 'submitted', limit = 50): Promise<PendingResult[]> {
  if (!isFirebaseConfigured()) return []
  const snap = await matches().where('resultStatus', '==', status).limit(limit).get()
  const out: PendingResult[] = []
  for (const doc of snap.docs) {
    const d = doc.data()
    const reportsSnap = await doc.ref.collection('reports').get()
    out.push({
      match: autoMatchFromDoc(doc.id, d),
      scoreA: typeof d.scoreA === 'number' ? d.scoreA : null,
      scoreB: typeof d.scoreB === 'number' ? d.scoreB : null,
      note: String(d.resultNote ?? ''),
      reports: reportsSnap.docs.map((r) => {
        const x = r.data()
        return {
          userId: String(x.userId),
          name: String(x.name ?? ''),
          side: x.side === 'A' || x.side === 'B' ? x.side : null,
          winnerSide: x.winnerSide === 'B' ? 'B' : 'A',
          scoreA: typeof x.scoreA === 'number' ? x.scoreA : null,
          scoreB: typeof x.scoreB === 'number' ? x.scoreB : null,
          note: String(x.note ?? ''),
          submittedAt: x.submittedAt?.toDate?.().toISOString() ?? '',
        }
      }),
    })
  }
  return out.sort((a, b) => b.match.createdAt.localeCompare(a.match.createdAt))
}

/**
 * Admin verifies (optionally correcting the winner) or rejects a submitted result. Verified results award SR to the
 * winning side and BR to everyone; each credit uses a per-match key, so a repeat can never double-pay.
 */
export async function reviewResult(admin: SessionUser, id: string, decision: unknown, winnerOverride: unknown, reviewNote: unknown) {
  if (!isAdmin(admin)) throw new HttpError(403, 'Admin access required.')
  if (decision !== 'verify' && decision !== 'reject') throw new HttpError(400, 'Choose verify or reject.')
  const note = cleanText(reviewNote, 500)
  const ref = matches().doc(cleanId(id))

  const outcome = await db().runTransaction(async (tx) => {
    const snap = await tx.get(ref)
    if (!snap.exists) throw new HttpError(404, 'Match not found.')
    const match = autoMatchFromDoc(snap.id, snap.data() ?? {})
    if (match.resultStatus !== 'submitted') throw new HttpError(409, 'There is no pending result for this match.')
    const winner = winnerOverride === 'A' || winnerOverride === 'B' ? winnerOverride : match.winnerSide
    const players = match.members.filter((m) => m.state === 'admitted')
    const notify: NewNotification[] = []

    if (decision === 'reject') {
      tx.update(ref, { resultStatus: 'rejected', reviewedBy: admin.id, reviewedAt: new Date(), reviewNote: note })
      for (const p of players) {
        notify.push({ userId: p.id, type: 'match_status', title: 'Result needs another look', message: note || 'An admin rejected the submitted result. Please resubmit it.', link: lobbyLink(match.id) })
      }
      return { match, notify, winner }
    }

    if (!winner) throw new HttpError(400, 'Pick the winning side to verify.')
    const sr = srPointsFor('match')
    for (const p of players) {
      if (p.side === winner) creditPointsInTx(tx, p.id, { key: `auto:${match.id}:sr`, type: 'sr', points: sr, label: `Match win · ${match.game || 'Lobby match'}` })
      creditPointsInTx(tx, p.id, { key: `auto:${match.id}:br`, type: 'br', points: BR_PARTICIPATION, label: `Bragging rights · ${match.game || 'Lobby match'}` })
      notify.push({
        userId: p.id,
        type: 'rating',
        title: p.side === winner ? 'Win verified' : 'Result verified',
        message: p.side === winner ? `+${sr} SR and +${BR_PARTICIPATION} BR awarded.` : `+${BR_PARTICIPATION} BR awarded for playing.`,
        link: null,
      })
    }
    tx.update(ref, { resultStatus: 'verified', winnerSide: winner, reviewedBy: admin.id, reviewedAt: new Date(), reviewNote: note })
    return { match, notify, winner }
  })

  await createNotifications(outcome.notify)
  await logAudit(admin, `result.${decision}`, { matchId: id, winnerSide: outcome.winner, note })
  return outcome.match
}
