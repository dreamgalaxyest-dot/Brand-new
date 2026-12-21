import 'server-only'
import { fetchJson, PlatformError, type PlatformAdapter, type PlatformCredentials } from './types'

const API = 'https://api.steampowered.com'

function apiKey(credentials: PlatformCredentials) {
  const key = credentials.apiKey || process.env.STEAM_WEB_API_KEY
  if (!key) throw new PlatformError('not_configured', 'Steam Web API key is not configured')
  return key
}

type VanityResponse = { response: { success: number; steamid?: string } }
type SummariesResponse = {
  response: {
    players: {
      steamid: string
      personaname: string
      avatarfull?: string
      profileurl?: string
      communityvisibilitystate?: number
      loccountrycode?: string
      timecreated?: number
    }[]
  }
}
type UserStatsResponse = { playerstats?: { gameName?: string; stats?: { name: string; value: number }[] } }
type RecentGamesResponse = {
  response: { total_count?: number; games?: { appid: number; name: string; playtime_forever: number; playtime_2weeks?: number }[] }
}

export const steamAdapter: PlatformAdapter = {
  platform: 'steam',
  label: 'Steam',
  hasServerCredentials: () => Boolean(process.env.STEAM_WEB_API_KEY),

  async resolve(gamertag, credentials) {
    const key = apiKey(credentials)
    let steamId = gamertag.trim()

    if (!/^\d{17}$/.test(steamId)) {
      const vanity = steamId.replace(/^https?:\/\/steamcommunity\.com\/id\//, '').replace(/\/$/, '')
      const data = await fetchJson<VanityResponse>(
        `${API}/ISteamUser/ResolveVanityURL/v1/?key=${encodeURIComponent(key)}&vanityurl=${encodeURIComponent(vanity)}`,
        { label: 'Steam' },
      )
      if (data.response.success !== 1 || !data.response.steamid) {
        throw new PlatformError('not_found', 'No Steam profile matches that vanity name or SteamID64')
      }
      steamId = data.response.steamid
    }

    const summary = await fetchJson<SummariesResponse>(
      `${API}/ISteamUser/GetPlayerSummaries/v2/?key=${encodeURIComponent(key)}&steamids=${steamId}`,
      { label: 'Steam' },
    )
    const player = summary.response.players[0]
    if (!player) throw new PlatformError('not_found', 'Steam profile not found')

    return {
      platformUserId: player.steamid,
      gamertag: player.personaname,
      avatarUrl: player.avatarfull ?? null,
      profile: {
        profileUrl: player.profileurl,
        public: player.communityvisibilitystate === 3,
        country: player.loccountrycode,
        createdAt: player.timecreated ? new Date(player.timecreated * 1000).toISOString() : undefined,
      },
    }
  },

  async fetchStats(steamId, credentials, options) {
    const key = apiKey(credentials)
    const appId = options?.gameId ?? process.env.STEAM_APP_ID

    // Games that publish a wins counter give a direct result signal.
    if (appId) {
      try {
        const data = await fetchJson<UserStatsResponse>(
          `${API}/ISteamUserStats/GetUserStatsForGame/v2/?key=${encodeURIComponent(key)}&steamid=${steamId}&appid=${appId}`,
          { label: 'Steam' },
        )
        const stats = data.playerstats?.stats ?? []
        const wins = stats.find((s) => /(^|_)wins?$/i.test(s.name) || s.name === 'total_wins')
        if (wins) {
          return { metric: `steam:${appId}:${wins.name}`, value: wins.value, raw: { gameName: data.playerstats?.gameName } }
        }
      } catch (error) {
        if (!(error instanceof PlatformError) || error.code === 'unauthorized') throw error
      }
    }

    // Fallback: total playtime is an activity signal, not a result signal.
    const recent = await fetchJson<RecentGamesResponse>(
      `${API}/IPlayerService/GetRecentlyPlayedGames/v1/?key=${encodeURIComponent(key)}&steamid=${steamId}`,
      { label: 'Steam' },
    )
    const games = recent.response.games ?? []
    const relevant = appId ? games.filter((g) => String(g.appid) === String(appId)) : games
    const minutes = relevant.reduce((sum, g) => sum + g.playtime_forever, 0)
    return {
      metric: appId ? `steam:${appId}:playtime_minutes` : 'steam:playtime_minutes',
      value: minutes,
      raw: { games: relevant.slice(0, 5).map((g) => ({ appid: g.appid, name: g.name, minutes: g.playtime_forever })) },
    }
  },
}
