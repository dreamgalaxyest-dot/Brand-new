import 'server-only'
import { cache } from 'react'
import { tierForRating, type RankTier } from '@/lib/data'
import { getPointTotals, type PointTotals } from '@/lib/points'
import { totalPoints } from '@/lib/progression'
import { getOrCreateProfile, type Profile } from '@/lib/profiles'
import { getSessionUser, type SessionUser } from '@/lib/session'
import { getPlayerSummary, type PlayerSummary } from '@/lib/stats'

export type Viewer = Profile &
  PlayerSummary &
  PointTotals & {
    /** SR + BR, floored. Drives the tier. */
    totalPoints: number
    tier: RankTier
  }

/** Tier for a user whose profile is not otherwise needed (e.g. when hosting a match). */
export async function getViewerTier(user: SessionUser): Promise<RankTier> {
  const points = await getPointTotals(user.id)
  return tierForRating(totalPoints(points.srPoints, points.brPoints))
}

/** The signed-in user: Better Auth identity + Firestore profile + Neon match stats. Null when signed out. */
export const getViewer = cache(async (): Promise<Viewer | null> => {
  const user = await getSessionUser()
  if (!user) return null
  const [profile, summary, points] = await Promise.all([
    getOrCreateProfile(user),
    getPlayerSummary(user.id).catch((error) => {
      console.error('[viewer] stats failed', error)
      return { sr: 1500, wins: 0, losses: 0, matchesPlayed: 0, position: null } satisfies PlayerSummary
    }),
    getPointTotals(user.id),
  ])
  const total = totalPoints(points.srPoints, points.brPoints)
  return { ...profile, ...summary, ...points, totalPoints: total, tier: tierForRating(total) }
})
