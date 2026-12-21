export type Platform = 'psn' | 'xbox' | 'steam'

export type PlatformErrorCode = 'not_configured' | 'unauthorized' | 'not_found' | 'rate_limited' | 'upstream'

export class PlatformError extends Error {
  code: PlatformErrorCode

  constructor(code: PlatformErrorCode, message: string) {
    super(message)
    this.name = 'PlatformError'
    this.code = code
  }
}

export type PlatformCredentials = {
  apiKey?: string
  npsso?: string
}

export type ResolvedAccount = {
  platformUserId: string
  gamertag: string
  avatarUrl: string | null
  profile: Record<string, unknown>
}

export type StatSample = {
  metric: string
  value: number
  raw?: Record<string, unknown>
}

export type FetchStatsOptions = {
  gameId?: string | null
}

export type PlatformAdapter = {
  platform: Platform
  label: string
  hasServerCredentials: () => boolean
  resolve: (gamertag: string, credentials: PlatformCredentials) => Promise<ResolvedAccount>
  fetchStats: (
    platformUserId: string,
    credentials: PlatformCredentials,
    options?: FetchStatsOptions,
  ) => Promise<StatSample>
}

export async function fetchJson<T>(
  url: string,
  init: { label: string; headers?: Record<string, string> },
): Promise<T> {
  let res: Response
  try {
    res = await fetch(url, { headers: init.headers, cache: 'no-store' })
  } catch {
    throw new PlatformError('upstream', `${init.label} is unreachable`)
  }
  if (res.status === 401 || res.status === 403) {
    throw new PlatformError('unauthorized', `${init.label} rejected the credentials`)
  }
  if (res.status === 404) throw new PlatformError('not_found', `${init.label} could not find that account`)
  if (res.status === 429) throw new PlatformError('rate_limited', `${init.label} rate limit reached`)
  if (!res.ok) throw new PlatformError('upstream', `${init.label} returned ${res.status}`)
  return (await res.json()) as T
}
