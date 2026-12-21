export const PLATFORM_IDS = ['psn', 'xbox', 'steam'] as const
export type PlatformId = (typeof PLATFORM_IDS)[number]

export type PlatformConfig = {
  id: PlatformId
  name: string
  mark: string
  idLabel: string
  placeholder: string
  hint: string
  maxLength: number
}

export const PLATFORMS: PlatformConfig[] = [
  {
    id: 'psn',
    name: 'PlayStation Network',
    mark: 'PS',
    idLabel: 'Online ID',
    placeholder: 'NovaStrike_77',
    hint: '3–16 characters: letters, numbers, - or _. Must start with a letter.',
    maxLength: 16,
  },
  {
    id: 'xbox',
    name: 'Xbox',
    mark: 'XB',
    idLabel: 'Gamertag',
    placeholder: 'NovaStrike#1234',
    hint: 'Up to 15 characters: letters, numbers and spaces, with an optional #suffix.',
    maxLength: 20,
  },
  {
    id: 'steam',
    name: 'Steam',
    mark: 'ST',
    idLabel: 'Profile URL, custom URL, or SteamID64',
    placeholder: 'steamcommunity.com/id/novastrike',
    hint: 'Paste your profile link, custom URL name, or 17-digit SteamID64.',
    maxLength: 120,
  },
]

export function isPlatformId(value: unknown): value is PlatformId {
  return typeof value === 'string' && (PLATFORM_IDS as readonly string[]).includes(value)
}

const PSN_ID = /^[A-Za-z][A-Za-z0-9_-]{2,15}$/
const XBOX_TAG = /^[A-Za-z0-9](?:[A-Za-z0-9 ]{0,14})(?:#\d{1,4})?$/
const STEAM_VANITY = /^[A-Za-z0-9_-]{2,32}$/
const STEAM_ID64 = /^7656119\d{10}$/
const STEAM_URL = /^(?:https?:\/\/)?(?:www\.)?steamcommunity\.com\/(id|profiles)\/([^/?#]+)\/?(?:[?#].*)?$/i

/** Validates and normalizes user input for a platform. Returns the identifier to store or an error message. */
export function normalizeGamertag(platform: PlatformId, raw: string): { value: string } | { error: string } {
  const input = raw.trim()
  if (!input) return { error: 'Enter your ID to link this platform.' }

  if (platform === 'psn') {
    return PSN_ID.test(input) ? { value: input } : { error: 'That does not look like a valid PSN Online ID.' }
  }

  if (platform === 'xbox') {
    const collapsed = input.replace(/\s+/g, ' ')
    return XBOX_TAG.test(collapsed) ? { value: collapsed } : { error: 'That does not look like a valid Xbox gamertag.' }
  }

  const urlMatch = input.match(STEAM_URL)
  const candidate = urlMatch ? urlMatch[2] : input
  if (urlMatch?.[1].toLowerCase() === 'profiles' || STEAM_ID64.test(candidate)) {
    return STEAM_ID64.test(candidate) ? { value: candidate } : { error: 'That Steam profile link has an invalid SteamID64.' }
  }
  return STEAM_VANITY.test(candidate)
    ? { value: candidate }
    : { error: 'Enter a Steam profile URL, custom URL name, or SteamID64.' }
}
