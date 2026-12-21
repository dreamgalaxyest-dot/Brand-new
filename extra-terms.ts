import type { RankTier } from '@/lib/data'
import type { MatchFormat } from '@/lib/progression'

/** How many players a match needs before it can go live, and how many can join. */
export const FORMAT_PLAYERS: Record<MatchFormat, { min: number; max: number }> = {
  '1v1': { min: 2, max: 2 },
  solo: { min: 1, max: 1 },
  team: { min: 2, max: 10 },
}

/** Highest interest (percent of principal) a Competitor backer may attach, by the backer's own tier. Gold and above only. */
export const EXTRA_INTEREST_CAP: Record<RankTier, number> = {
  Bronze: 0,
  Silver: 0,
  Gold: 2,
  Platinum: 4,
  Diamond: 6,
  Nebula: 8,
  Supernova: 10,
}

/** Per-player amounts a backer can offer once a match is live, in cents. */
export const EXTRA_SHARE_OPTIONS_CENTS = [100, 200, 500, 1000, 2000, 2500, 5000] as const
export const EXTRA_MIN_SHARE_CENTS = 100
export const EXTRA_MAX_SHARE_CENTS = 5000

export const PAYBACK_DAYS_MIN = 1
export const PAYBACK_DAYS_MAX = 90
export const PAYBACK_DAYS_DEFAULT = 14

export const OFFER_TTL_MS = 24 * 60 * 60 * 1000
export const MAX_PENDING_OFFERS_PER_BACKER = 3

export type OfferTerms = {
  playerCount: number
  shareCents: number
  totalCents: number
  interestPct: number
  /** Interest owed by each player on their share. */
  interestCents: number
  /** Principal plus interest owed by each player. */
  repayCents: number
}

/** The amount is split evenly: every player receives the same share and carries the same interest. */
export function offerTerms(playerCount: number, shareCents: number, interestPct: number): OfferTerms {
  const interestCents = Math.round((shareCents * interestPct) / 100)
  return {
    playerCount,
    shareCents,
    totalCents: shareCents * playerCount,
    interestPct,
    interestCents,
    repayCents: shareCents + interestCents,
  }
}

export const interestCapFor = (tier: RankTier) => EXTRA_INTEREST_CAP[tier]

export const MS_PER_DAY = 24 * 60 * 60 * 1000

export const formatDueDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })

export function daysUntil(iso: string, now = Date.now()) {
  return Math.ceil((new Date(iso).getTime() - now) / MS_PER_DAY)
}
