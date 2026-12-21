export type LiveStream = {
  id: string
  player: string
  skillRating: number
  title: string
  backers: number
  backerGoal: number
  flvUrl: string
}

const DEMO_FLV = process.env.NEXT_PUBLIC_DEMO_FLV_URL ?? ''

export const STREAMS: LiveStream[] = [
  { id: 'nova', player: 'NovaStrike', skillRating: 2412, title: 'Ranked grind to Diamond', backers: 62, backerGoal: 100, flvUrl: DEMO_FLV },
  { id: 'kite', player: 'KiteRunner', skillRating: 1988, title: 'Bracket finals warmup', backers: 34, backerGoal: 100, flvUrl: DEMO_FLV },
  { id: 'vale', player: 'ValeQueen', skillRating: 2650, title: 'Undefeated streak: day 9', backers: 88, backerGoal: 100, flvUrl: DEMO_FLV },
]

export function getStream(id: string) {
  return STREAMS.find((s) => s.id === id) ?? { ...STREAMS[0], id, player: id }
}

export function neighbor(id: string, dir: 1 | -1) {
  const i = STREAMS.findIndex((s) => s.id === id)
  if (i === -1) return null
  return STREAMS[i + dir]?.id ?? null
}
