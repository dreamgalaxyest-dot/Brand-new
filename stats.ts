import 'server-only'
import { and, desc, eq, gt, or } from 'drizzle-orm'
import { db } from '@/lib/db'
import { matches, playerStats, user } from '@/lib/db/schema'
import { tierForRating, type LeaderboardEntry, type MatchResult } from '@/lib/data'
import { getProfiles } from '@/lib/profiles'
import { getPointTotalsMany } from '@/lib/points'
import { totalPoints } from '@/lib/progression'

export type PlayerSummary = {
  sr: number
  wins: number
  losses: number
  matchesPlayed: number
  /** Global position by skill rating, or null until the player has a verified result. */
  position: number | null
}

export async function getPlayerSummary(userId: string): Promise<PlayerSummary> {
  const [row] = await db.select().from(playerStats).where(eq(playerStats.userId, userId))
  if (!row) return { sr: 1500, wins: 0, losses: 0, matchesPlayed: 0, position: null }
  let position: number | null = null
  if (row.matchesPlayed > 0) {
    const ahead = await db
      .select({ id: playerStats.userId })
      .from(playerStats)
      .where(and(gt(playerStats.matchesPlayed, 0), gt(playerStats.sr, row.sr)))
    position = ahead.length + 1
  }
  return { sr: row.sr, wins: row.wins, losses: row.losses, matchesPlayed: row.matchesPlayed, position }
}

export async function getLeaderboard(limit = 10): Promise<LeaderboardEntry[]> {
  try {
    const rows = await db
      .select({ userId: playerStats.userId, sr: playerStats.sr, name: user.name })
      .from(playerStats)
      .innerJoin(user, eq(user.id, playerStats.userId))
      .where(gt(playerStats.matchesPlayed, 0))
      .orderBy(desc(playerStats.sr))
      .limit(Math.max(limit * 5, 50))
    const ids = rows.map((r) => r.userId)
    const [profiles, points] = await Promise.all([getProfiles(ids), getPointTotalsMany(ids)])
    return rows
      .map((r) => {
        const profile = profiles.get(r.userId)
        const p = points.get(r.userId)
        const total = totalPoints(p?.srPoints ?? 0, p?.brPoints ?? 0)
        return {
          userId: r.userId,
          tag: profile?.tag || r.name,
          region: profile?.region ?? '',
          rating: total,
          rank: tierForRating(total),
        }
      })
      .sort((a, b) => b.rating - a.rating)
      .slice(0, limit)
  } catch (error) {
    console.error('[stats] leaderboard failed', error)
    return []
  }
}

export async function getRecentMatches(userId: string, limit = 10): Promise<MatchResult[]> {
  try {
    const rows = await db
      .select()
      .from(matches)
      .where(and(eq(matches.status, 'complete'), or(eq(matches.playerAUserId, userId), eq(matches.playerBUserId, userId))))
      .orderBy(desc(matches.endedAt))
      .limit(limit)
    return rows.flatMap((m): MatchResult[] => {
      const slot = m.playerAUserId === userId ? 'A' : 'B'
      if (!m.winnerSlot) return []
      const mine = slot === 'A' ? m.scoreA : m.scoreB
      const theirs = slot === 'A' ? m.scoreB : m.scoreA
      const opponent = (slot === 'A' ? m.playerBName : m.playerAName) ?? 'Unknown'
      const verification = m.verification as { ratingChange?: Record<string, unknown> } | null
      const change = verification?.ratingChange?.[slot]
      return [
        {
          id: m.id,
          opponent,
          label: m.label,
          result: m.winnerSlot === slot ? 'W' : 'L',
          score: `${mine ?? 0}–${theirs ?? 0}`,
          ratingChange: typeof change === 'number' ? change : undefined,
          playedAt: (m.endedAt ?? m.updatedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        },
      ]
    })
  } catch (error) {
    console.error('[stats] recent matches failed', error)
    return []
  }
}
