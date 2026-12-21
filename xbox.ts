import 'server-only'
import { fetchJson, PlatformError, type PlatformAdapter, type PlatformCredentials } from './types'

const API = 'https://xbl.io/api/v2'

function requestInit(credentials: PlatformCredentials) {
  const key = credentials.apiKey || process.env.OPENXBL_API_KEY
  if (!key) throw new PlatformError('not_configured', 'OpenXBL API key is not configured')
  return {
    label: 'OpenXBL',
    headers: { 'X-Authorization': key, Accept: 'application/json', 'Accept-Language': 'en-US' },
  }
}

type SearchPerson = {
  xuid: string
  gamertag?: string
  modernGamertag?: string
  displayPicRaw?: string
  gamerScore?: string
  xboxOneRep?: string
  presenceState?: string
}
type SearchResponse = { people?: SearchPerson[]; content?: { people?: SearchPerson[] } }
type AccountResponse = {
  profileUsers?: { id: string; settings: { id: string; value: string }[] }[]
}

function setting(data: AccountResponse, id: string) {
  return data.profileUsers?.[0]?.settings.find((s) => s.id === id)?.value
}

export const xboxAdapter: PlatformAdapter = {
  platform: 'xbox',
  label: 'Xbox',
  hasServerCredentials: () => Boolean(process.env.OPENXBL_API_KEY),

  async resolve(gamertag, credentials) {
    const init = requestInit(credentials)
    const data = await fetchJson<SearchResponse>(`${API}/search/${encodeURIComponent(gamertag.trim())}`, init)
    const people = data.people ?? data.content?.people ?? []
    const wanted = gamertag.trim().toLowerCase()
    const person =
      people.find((p) => (p.modernGamertag ?? p.gamertag ?? '').toLowerCase() === wanted) ?? people[0]
    if (!person) throw new PlatformError('not_found', 'No Xbox profile matches that gamertag')

    return {
      platformUserId: person.xuid,
      gamertag: person.modernGamertag ?? person.gamertag ?? gamertag,
      avatarUrl: person.displayPicRaw ?? null,
      profile: {
        gamerscore: person.gamerScore ? Number(person.gamerScore) : undefined,
        reputation: person.xboxOneRep,
        presence: person.presenceState,
      },
    }
  },

  async fetchStats(xuid, credentials) {
    const init = requestInit(credentials)
    const data = await fetchJson<AccountResponse>(`${API}/account/${encodeURIComponent(xuid)}`, init)
    const gamerscore = Number(setting(data, 'Gamerscore') ?? 0)
    return {
      metric: 'xbox:gamerscore',
      value: gamerscore,
      raw: { tier: setting(data, 'AccountTier'), gamertag: setting(data, 'Gamertag') },
    }
  },
}
