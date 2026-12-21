export type RankTier = 'Bronze' | 'Silver' | 'Gold' | 'Platinum' | 'Diamond' | 'Nebula' | 'Supernova'

export type BracketMatch = {
  id: string
  label?: string
  winnerSlot?: 'A' | 'B' | null
  verificationStatus?: 'none' | 'pending' | 'verified' | 'unverified' | 'disputed'
  round: number
  status: 'complete' | 'live' | 'upcoming'
  playerA: { tag: string; seed: number; score: number | null } | null
  playerB: { tag: string; seed: number; score: number | null } | null
  startsAt?: string
  /** Set by the bracket API: whether the current viewer may report this match's result. */
  canReport?: boolean
}

export type EventStatus = 'live' | 'registering' | 'upcoming' | 'complete'

/** A tournament event stored in Firestore (`events/{id}`). */
export type TournamentEvent = {
  id: string
  ownerId: string
  ownerName: string
  name: string
  game: string
  format: string
  status: EventStatus
  maxPlayers: number
  prize: string
  startsAt: string | null
  createdAt: string
}

export type MatchResult = {
  id: string
  opponent: string
  label: string
  result: 'W' | 'L'
  score: string
  ratingChange?: number
  playedAt: string
}

export type LeaderboardEntry = {
  userId: string
  tag: string
  region: string
  rating: number
  rank: RankTier
}

export const rankTiers: { tier: RankTier; min: number }[] = [
  { tier: 'Bronze', min: 0 },
  { tier: 'Silver', min: 1000 },
  { tier: 'Gold', min: 1400 },
  { tier: 'Platinum', min: 1800 },
  { tier: 'Diamond', min: 2200 },
  { tier: 'Nebula', min: 2600 },
  { tier: 'Supernova', min: 3000 },
]

export function tierForRating(rating: number): RankTier {
  let current: RankTier = rankTiers[0].tier
  for (const t of rankTiers) {
    if (rating >= t.min) current = t.tier
  }
  return current
}

/** Names a bracket round relative to the final, e.g. 3 rounds: Quarterfinals, Semifinals, Grand Final. */
export function roundName(round: number, totalRounds: number): string {
  const fromEnd = totalRounds - round
  if (fromEnd === 0) return 'Grand Final'
  if (fromEnd === 1) return 'Semifinals'
  if (fromEnd === 2) return 'Quarterfinals'
  return `Round of ${2 ** (fromEnd + 1)}`
}

export const REGIONS = ['NA East', 'NA West', 'EU West', 'BR', 'KR'] as const

export type Campaign = {
  id: string
  title: string
  host: string
  game: string
  description: string
  raised: number
  goal: number
  backers: number
  daysLeft: number
  stakes: string
}

export type NewsItem = {
  id: string
  title: string
  summary: string
  category: 'Platform' | 'Patch' | 'Event' | 'Community'
  date: string
  readTime: string
}
