import type { MatchFormat } from '@/lib/progression'

export type CategoryId = 'basketball' | 'shooters' | 'fighting' | 'football' | 'soccer' | 'racing-br'

export type GameCategory = {
  id: CategoryId
  label: string
  blurb: string
}

export const CATEGORIES: readonly GameCategory[] = [
  { id: 'basketball', label: 'Basketball', blurb: 'Hardwood sims with 1v1 duels, ranked runs and full team play.' },
  { id: 'shooters', label: 'Shooters / FPS', blurb: 'Tactical and arcade shooters, solo or in squads.' },
  { id: 'fighting', label: 'Fighting / Combat', blurb: 'Head-to-head duels in fighting and combat sports games.' },
  { id: 'football', label: 'Football', blurb: 'Pro and college football, one on one or co-op.' },
  { id: 'soccer', label: 'Soccer', blurb: 'Club and national-team soccer from friendly duels to pro clubs.' },
  { id: 'racing-br', label: 'Racing & Battle Royale', blurb: 'Lap times, last-lobby-standing drops and everything between.' },
]

/** A game family inside a category. Editions are suggestions; hosts can type any edition. */
export type CatalogGame = {
  id: string
  category: CategoryId
  title: string
  editions: readonly string[]
  formats: readonly MatchFormat[]
}

export const CATALOG: readonly CatalogGame[] = [
  { id: 'nba-2k', category: 'basketball', title: 'NBA 2K', editions: ['NBA 2K27', 'NBA 2K26'], formats: ['1v1', 'solo', 'team'] },
  { id: 'call-of-duty', category: 'shooters', title: 'Call of Duty', editions: ['Black Ops 7', 'Modern Warfare III'], formats: ['1v1', 'solo', 'team'] },
  { id: 'mortal-kombat', category: 'fighting', title: 'Mortal Kombat', editions: ['Mortal Kombat 1'], formats: ['1v1'] },
  { id: 'ufc', category: 'fighting', title: 'UFC', editions: ['UFC 5'], formats: ['1v1'] },
  { id: 'madden', category: 'football', title: 'Madden NFL', editions: ['Madden NFL 27', 'Madden NFL 26'], formats: ['1v1', 'team'] },
  { id: 'college-football', category: 'football', title: 'College Football', editions: ['College Football 27', 'College Football 26'], formats: ['1v1', 'team'] },
  { id: 'ea-fc', category: 'soccer', title: 'EA Sports FC', editions: ['EA Sports FC 27', 'EA Sports FC 26'], formats: ['1v1', 'team'] },
  { id: 'forza', category: 'racing-br', title: 'Forza', editions: ['Forza Horizon 5', 'Forza Motorsport'], formats: ['solo', '1v1'] },
  { id: 'gran-turismo', category: 'racing-br', title: 'Gran Turismo', editions: ['Gran Turismo 7'], formats: ['solo', '1v1'] },
  { id: 'fortnite', category: 'racing-br', title: 'Fortnite', editions: ['Battle Royale'], formats: ['solo', 'team'] },
  { id: 'apex', category: 'racing-br', title: 'Apex Legends', editions: ['Apex Legends'], formats: ['solo', 'team'] },
]

/** Sentinel game id for titles that are not in the catalog; the host types the title in. */
export const OTHER_GAME = 'other'

const ALL_FORMATS: readonly MatchFormat[] = ['1v1', 'solo', 'team']

export const getCategory = (id: string) => CATEGORIES.find((c) => c.id === id)

export const gamesInCategory = (category: string) => CATALOG.filter((g) => g.category === category)

export const getCatalogGame = (id: string) => CATALOG.find((g) => g.id === id)

/** Formats a game supports. Titles outside the catalog may offer any format. */
export const formatsForGame = (gameId: string): readonly MatchFormat[] => getCatalogGame(gameId)?.formats ?? ALL_FORMATS

export type Platform = 'playstation' | 'xbox' | 'steam'

export const PLATFORMS: { id: Platform; label: string }[] = [
  { id: 'playstation', label: 'PlayStation' },
  { id: 'xbox', label: 'Xbox' },
  { id: 'steam', label: 'Steam / PC' },
]

export const platformLabel = (id: string) => PLATFORMS.find((p) => p.id === id)?.label ?? id
