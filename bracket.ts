import 'server-only'
import { asc, eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { matches, type MatchRow } from '@/lib/db/schema'
import type { BracketMatch } from '@/lib/data'
import { canActOnMatch, type SessionUser } from '@/lib/session'

export function toBracketMatch(row: MatchRow): BracketMatch {
  return {
    id: row.id,
    label: row.label,
    round: row.round,
    status: row.status,
    startsAt: row.startsAt ?? undefined,
    winnerSlot: row.winnerSlot,
    verificationStatus: row.verificationStatus,
    playerA: row.playerAName ? { tag: row.playerAName, seed: row.playerASeed ?? 0, score: row.scoreA } : null,
    playerB: row.playerBName ? { tag: row.playerBName, seed: row.playerBSeed ?? 0, score: row.scoreB } : null,
  }
}

export async function getBracket(tournamentId: string): Promise<BracketMatch[]> {
  const rows = await db
    .select()
    .from(matches)
    .where(eq(matches.tournamentId, tournamentId))
    .orderBy(asc(matches.round), asc(matches.position))
  return rows.map(toBracketMatch)
}

/** Same as getBracket, but flags which matches the viewer may report using the conclude route's own rule. */
export async function getBracketForViewer(tournamentId: string, viewer: SessionUser | null): Promise<BracketMatch[]> {
  const rows = await db
    .select()
    .from(matches)
    .where(eq(matches.tournamentId, tournamentId))
    .orderBy(asc(matches.round), asc(matches.position))
  return rows.map((row) => ({ ...toBracketMatch(row), canReport: canActOnMatch(viewer, row) }))
}

/** Loads the stored bracket, or an empty one if the database is unreachable. */
export async function getBracketWithFallback(tournamentId: string): Promise<BracketMatch[]> {
  try {
    return await getBracket(tournamentId)
  } catch (error) {
    console.error('[bracket] load failed', error)
    return []
  }
}

export async function getMatch(matchId: string) {
  const [row] = await db.select().from(matches).where(eq(matches.id, matchId))
  return row ?? null
}

export async function listStreamableMatches() {
  return db.select().from(matches).orderBy(asc(matches.round), asc(matches.position))
}
