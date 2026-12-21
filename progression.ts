import type { RankTier } from '@/lib/data'

/** A match, team match or tournament cannot start until this many backers have pledged. */
export const BACKER_GATE = 100

/** Competitor daily backing obligation ceiling, in dollars. */
export const DAILY_BACKING_CAP = 25

/** Fee-safe minimum backing per competitor tier (covers $0.30 + 2.9% card processing), in dollars. */
export const TIER_MIN_BACKING: Record<RankTier, number> = {
  Bronze: 1,
  Silver: 1.5,
  Gold: 2,
  Platinum: 2.5,
  Diamond: 3,
  Nebula: 4,
  Supernova: 5,
}

export const MAX_BACKING = 5

export type PlayerMode = 'competitor' | 'fan'

export const PLAYER_MODES: readonly PlayerMode[] = ['competitor', 'fan']

/** Dollars are stored as integer cents everywhere to avoid float drift. */
export const toCents = (dollars: number) => Math.round(dollars * 100)

export const formatDollars = (cents: number) => `$${(cents / 100).toFixed(2)}`

/** Skill Rating points for a standard 1v1 / team match win (the 1x base). */
export const BASE_SR_POINTS = 25

export type SrKind = 'match' | 'tournament' | 'championship'

export const SR_MULTIPLIERS: Record<SrKind, number> = { match: 1, tournament: 3, championship: 5 }

export const SR_KIND_LABELS: Record<SrKind, string> = {
  match: 'Match win',
  tournament: 'Tournament win',
  championship: 'Championship win',
}

export const srPointsFor = (kind: SrKind) => BASE_SR_POINTS * SR_MULTIPLIERS[kind]

/** Backer Rating multiplier: Competitors earn 1 BR per dollar backed, Fans earn 2. */
export const BR_MULTIPLIER: Record<PlayerMode, number> = { competitor: 1, fan: 2 }

export const brPointsFor = (cents: number, mode: PlayerMode) => (cents / 100) * BR_MULTIPLIER[mode]

/** Tier points are whole numbers; fractional BR from 50-cent pledges is kept but floored for display. */
export const totalPoints = (sr: number, br: number) => Math.floor(sr + br)

export type DailyProgress = {
  day: string
  playersBacked: number
  spentCents: number
  capCents: number
  remainingCents: number
  /** How many more $1.00 Bronze-baseline players fit under today's cap. */
  remainingPlayers: number
  complete: boolean
}

export const DAILY_CAP_CENTS = toCents(DAILY_BACKING_CAP)

/** Backing days roll over at 00:00 UTC. */
export const dayKey = (date = new Date()) => date.toISOString().slice(0, 10)

export function dailyProgress(spentCents: number, playersBacked: number, day = dayKey()): DailyProgress {
  const remainingCents = Math.max(0, DAILY_CAP_CENTS - spentCents)
  const remainingPlayers = Math.floor(remainingCents / toCents(TIER_MIN_BACKING.Bronze))
  return {
    day,
    playersBacked,
    spentCents,
    capCents: DAILY_CAP_CENTS,
    remainingCents,
    remainingPlayers,
    complete: remainingPlayers === 0,
  }
}

export type MatchFormat = '1v1' | 'solo' | 'team'

export const MATCH_FORMATS: { id: MatchFormat; label: string }[] = [
  { id: '1v1', label: '1v1 Duel' },
  { id: 'solo', label: 'Solo Ranked' },
  { id: 'team', label: 'Team Match' },
]
