import 'server-only'
import { and, desc, eq, inArray, lte, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { awardSrPoints, srKindForMatch } from '@/lib/points'
import { linkedAccounts, matches, playerStats, statSnapshots, type MatchRow, type VerificationStatus } from '@/lib/db/schema'
import { credentialsFor, recordSnapshot } from '@/lib/linked-accounts'
import { getAdapter, PlatformError } from '@/lib/platform-adapters'

type Slot = 'A' | 'B'

export type PlayerEvidence = {
  slot: Slot
  userId: string | null
  platform: string | null
  gamertag: string | null
  metric: string | null
  before: number | null
  after: number | null
  delta: number | null
  error: string | null
}

export type VerificationReport = {
  status: VerificationStatus
  reason: string
  reportedWinner: Slot
  evidence: PlayerEvidence[]
  ratingChange: Partial<Record<Slot, number>>
  advancedTo: string | null
  checkedAt: string
}

async function collectEvidence(match: MatchRow, slot: Slot): Promise<PlayerEvidence> {
  const userId = slot === 'A' ? match.playerAUserId : match.playerBUserId
  const base: PlayerEvidence = {
    slot,
    userId,
    platform: null,
    gamertag: null,
    metric: null,
    before: null,
    after: null,
    delta: null,
    error: null,
  }
  if (!userId) return { ...base, error: 'No platform account bound to this slot' }

  const accounts = await db
    .select()
    .from(linkedAccounts)
    .where(
      match.platform
        ? and(eq(linkedAccounts.userId, userId), eq(linkedAccounts.platform, match.platform))
        : eq(linkedAccounts.userId, userId),
    )
  const account = accounts[0]
  if (!account?.platformUserId) return { ...base, error: 'Player has no linked account for this platform' }

  const withAccount = { ...base, platform: account.platform, gamertag: account.gamertag }
  const cutoff = match.startedAt ?? new Date()

  const [baseline] = await db
    .select()
    .from(statSnapshots)
    .where(
      and(
        eq(statSnapshots.linkedAccountId, account.id),
        eq(statSnapshots.userId, userId),
        lte(statSnapshots.capturedAt, cutoff),
      ),
    )
    .orderBy(desc(statSnapshots.capturedAt))
    .limit(1)

  try {
    const sample = await getAdapter(account.platform).fetchStats(account.platformUserId, credentialsFor(account), {
      gameId: match.game && /^\d+$/.test(match.game) ? match.game : null,
    })
    await recordSnapshot(account, sample, match.id)
    const before = baseline && baseline.metric === sample.metric ? baseline.value : null
    return {
      ...withAccount,
      metric: sample.metric,
      before,
      after: sample.value,
      delta: before === null ? null : sample.value - before,
    }
  } catch (error) {
    return { ...withAccount, error: error instanceof PlatformError ? error.message : 'Platform lookup failed' }
  }
}

/**
 * Decide whether the platform data backs the reported result.
 * - verified:   the reported winner's tracked metric moved during the match window
 * - disputed:   the reported winner shows no activity while the loser does
 * - unverified: not enough linked-account data to confirm either way
 */
function judge(winner: PlayerEvidence, loser: PlayerEvidence): { status: VerificationStatus; reason: string } {
  if (winner.delta !== null && winner.delta > 0) {
    return { status: 'verified', reason: `${winner.metric} increased by ${winner.delta} for the reported winner` }
  }
  if (winner.delta === 0 && loser.delta !== null && loser.delta > 0) {
    return { status: 'disputed', reason: 'Reported winner shows no activity while the opponent does' }
  }
  if (winner.error && loser.error) {
    return { status: 'unverified', reason: 'Neither player has a verifiable linked account; result is self-reported' }
  }
  return { status: 'unverified', reason: winner.error ?? 'No stat change detected yet; result accepted as reported' }
}

function eloDelta(winnerSr: number, loserSr: number, k = 32) {
  const expected = 1 / (1 + 10 ** ((loserSr - winnerSr) / 400))
  return Math.max(1, Math.round(k * (1 - expected)))
}

async function updateStats(winnerId: string | null, loserId: string | null, verified: boolean) {
  const ids = [winnerId, loserId].filter((id): id is string => Boolean(id))
  if (!ids.length) return {}

  const existing = await db.select().from(playerStats).where(inArray(playerStats.userId, ids))
  const sr = (id: string | null) => existing.find((r) => r.userId === id)?.sr ?? 1500
  const change = eloDelta(sr(winnerId), sr(loserId))

  for (const [id, won] of [
    [winnerId, true],
    [loserId, false],
  ] as const) {
    if (!id) continue
    const delta = won ? change : -change
    await db
      .insert(playerStats)
      .values({
        userId: id,
        wins: won ? 1 : 0,
        losses: won ? 0 : 1,
        matchesPlayed: 1,
        sr: 1500 + delta,
        verifiedMatches: verified ? 1 : 0,
      })
      .onConflictDoUpdate({
        target: playerStats.userId,
        set: {
          wins: sql`${playerStats.wins} + ${won ? 1 : 0}`,
          losses: sql`${playerStats.losses} + ${won ? 0 : 1}`,
          matchesPlayed: sql`${playerStats.matchesPlayed} + 1`,
          sr: sql`greatest(0, ${playerStats.sr} + ${delta})`,
          verifiedMatches: sql`${playerStats.verifiedMatches} + ${verified ? 1 : 0}`,
          updatedAt: new Date(),
        },
      })
  }
  return { winner: change, loser: -change }
}

async function advanceWinner(match: MatchRow, winner: Slot) {
  if (!match.nextMatchId || !match.nextSlot) return null
  const name = winner === 'A' ? match.playerAName : match.playerBName
  const seed = winner === 'A' ? match.playerASeed : match.playerBSeed
  const userId = winner === 'A' ? match.playerAUserId : match.playerBUserId

  const fields =
    match.nextSlot === 'A'
      ? { playerAName: name, playerASeed: seed, playerAUserId: userId, scoreA: null }
      : { playerBName: name, playerBSeed: seed, playerBUserId: userId, scoreB: null }

  await db
    .update(matches)
    .set({ ...fields, updatedAt: new Date() })
    .where(eq(matches.id, match.nextMatchId))
  return match.nextMatchId
}

export class MatchStateError extends Error {}

/** Concludes a match, verifies the result from linked accounts, updates stats, and advances the bracket. */
export async function concludeAndVerify(matchId: string, scoreA: number, scoreB: number): Promise<VerificationReport> {
  const [match] = await db.select().from(matches).where(eq(matches.id, matchId))
  if (!match) throw new MatchStateError('Match not found')
  if (match.status === 'complete') throw new MatchStateError('Match is already concluded')
  if (!match.playerAName || !match.playerBName) throw new MatchStateError('Both bracket slots must be filled')
  if (scoreA === scoreB) throw new MatchStateError('Scores cannot be tied')

  // Claim the match atomically so concurrent reports can't double-advance.
  const claimed = await db
    .update(matches)
    .set({ verificationStatus: 'pending', updatedAt: new Date() })
    .where(and(eq(matches.id, matchId), inArray(matches.status, ['upcoming', 'live']), sql`"verificationStatus" <> 'pending'`))
    .returning({ id: matches.id })
  if (!claimed.length) throw new MatchStateError('Verification already in progress')

  try {
    const winner: Slot = scoreA > scoreB ? 'A' : 'B'
    const loser: Slot = winner === 'A' ? 'B' : 'A'
    const [evA, evB] = await Promise.all([collectEvidence(match, 'A'), collectEvidence(match, 'B')])
    const bySlot = { A: evA, B: evB }
    const verdict = judge(bySlot[winner], bySlot[loser])
    const disputed = verdict.status === 'disputed'

    // Stats are not idempotent, so record that they were applied; a retry after a later failure reuses them.
    const stored = (match.verification ?? {}) as { statsApplied?: { winner?: number; loser?: number } }
    let rating: { winner?: number; loser?: number } = {}
    if (!disputed) {
      if (stored.statsApplied) {
        rating = stored.statsApplied
      } else {
        rating = await updateStats(bySlot[winner].userId, bySlot[loser].userId, verdict.status === 'verified')
        await db
          .update(matches)
          .set({ verification: { ...stored, statsApplied: rating }, updatedAt: new Date() })
          .where(eq(matches.id, matchId))
      }
    }
    const winnerId = bySlot[winner].userId
    if (!disputed && winnerId) {
      const kind = await srKindForMatch(match)
      await awardSrPoints(winnerId, `sr_${match.id}`, kind, match.label).catch((error) =>
        console.error('[verification] SR award failed', error),
      )
    }
    const advancedTo = disputed ? null : await advanceWinner(match, winner)

    const report: VerificationReport = {
      ...verdict,
      reportedWinner: winner,
      evidence: [evA, evB],
      ratingChange: rating.winner !== undefined ? { [winner]: rating.winner, [loser]: rating.loser } : {},
      advancedTo,
      checkedAt: new Date().toISOString(),
    }

    await db
      .update(matches)
      .set({
        scoreA,
        scoreB,
        // Disputed results stay open for an admin to review.
        status: disputed ? 'live' : 'complete',
        winnerSlot: disputed ? null : winner,
        verificationStatus: verdict.status,
        verification: report as unknown as Record<string, unknown>,
        endedAt: disputed ? null : new Date(),
        updatedAt: new Date(),
      })
      .where(eq(matches.id, matchId))

    return report
  } catch (error) {
    await db.update(matches).set({ verificationStatus: 'none', updatedAt: new Date() }).where(eq(matches.id, matchId))
    throw error
  }
}

export async function startMatch(matchId: string) {
  await db
    .update(matches)
    .set({ status: 'live', startedAt: sql`coalesce(${matches.startedAt}, now())`, updatedAt: new Date() })
    .where(and(eq(matches.id, matchId), eq(matches.status, 'upcoming')))
}
