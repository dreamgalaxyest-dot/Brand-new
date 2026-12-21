export const TOURNAMENT_FORMATS = [
  { id: 'Team', label: 'Team', hint: 'Teams enter by team name and play single elimination.' },
  { id: '1v1 / King of the Hill', label: '1v1 / King of the Hill', hint: 'Players duel one on one; the winner stays on top of the bracket.' },
] as const

export const TOURNAMENT_FORMAT_IDS: string[] = TOURNAMENT_FORMATS.map((f) => f.id)
