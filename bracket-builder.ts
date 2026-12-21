import 'server-only'
import { eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { matches } from '@/lib/db/schema'
import { roundName } from '@/lib/data'
import { HttpError } from '@/lib/session'

const SIZES = [2, 4, 8, 16]
const NAME_PATTERN = /^[A-Za-z0-9_][A-Za-z0-9_ .-]{0,23}$/

/** Standard single-elimination seed order so seed 1 and 2 can only meet in the final. */
function seedOrder(size: number): number[] {
  let seeds = [1]
  while (seeds.length < size) {
    const total = seeds.length * 2 + 1
    seeds = seeds.flatMap((s) => [s, total - s])
  }
  return seeds
}

/** Generates a single-elimination bracket in Neon for a Firestore event. Names are listed in seed order. */
export async function createBracket(eventId: string, rawNames: string[]): Promise<number> {
  const names = rawNames.map((n) => n.trim()).filter(Boolean)
  if (!SIZES.includes(names.length)) throw new HttpError(400, 'Enter 2, 4, 8 or 16 players, one per line.')
  if (names.some((n) => !NAME_PATTERN.test(n))) {
    throw new HttpError(400, 'Player names may use letters, numbers, spaces, dots, dashes and underscores (24 max).')
  }
  if (new Set(names.map((n) => n.toLowerCase())).size !== names.length) throw new HttpError(400, 'Player names must be unique.')

  const existing = await db.select({ id: matches.id }).from(matches).where(eq(matches.tournamentId, eventId)).limit(1)
  if (existing.length) throw new HttpError(409, 'This event already has a bracket.')

  const size = names.length
  const totalRounds = Math.log2(size)
  const order = seedOrder(size)
  const id = (round: number, position: number) => `${eventId}-r${round}-m${position + 1}`

  const rows: (typeof matches.$inferInsert)[] = []
  for (let round = 1; round <= totalRounds; round++) {
    const count = size / 2 ** round
    for (let position = 0; position < count; position++) {
      const isFinal = round === totalRounds
      const base = {
        id: id(round, position),
        tournamentId: eventId,
        label: `${roundName(round, totalRounds)}${count > 1 ? ` ${position + 1}` : ''}`,
        round,
        position,
        nextMatchId: isFinal ? null : id(round + 1, Math.floor(position / 2)),
        nextSlot: isFinal ? null : ((position % 2 === 0 ? 'A' : 'B') as 'A' | 'B'),
      }
      if (round === 1) {
        const seedA = order[position * 2]
        const seedB = order[position * 2 + 1]
        rows.push({
          ...base,
          playerAName: names[seedA - 1],
          playerASeed: seedA,
          playerBName: names[seedB - 1],
          playerBSeed: seedB,
        })
      } else {
        rows.push(base)
      }
    }
  }

  await db.insert(matches).values(rows)
  return rows.length
}
