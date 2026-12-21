import 'server-only'
import {
  exchangeAccessCodeForAuthTokens,
  exchangeNpssoForAccessCode,
  getProfileFromUserName,
  getUserTrophyProfileSummary,
  type AuthorizationPayload,
} from 'psn-api'
import { PlatformError, type PlatformAdapter, type PlatformCredentials } from './types'

const tokenCache = new Map<string, { auth: AuthorizationPayload; expiresAt: number }>()

async function authorize(credentials: PlatformCredentials): Promise<AuthorizationPayload> {
  const npsso = credentials.npsso || process.env.PSN_NPSSO
  if (!npsso) throw new PlatformError('not_configured', 'PSN NPSSO token is not configured')

  const cached = tokenCache.get(npsso)
  if (cached && cached.expiresAt > Date.now() + 60_000) return cached.auth

  try {
    const code = await exchangeNpssoForAccessCode(npsso)
    const tokens = await exchangeAccessCodeForAuthTokens(code)
    const auth = { accessToken: tokens.accessToken }
    tokenCache.set(npsso, { auth, expiresAt: Date.now() + tokens.expiresIn * 1000 })
    return auth
  } catch {
    throw new PlatformError('unauthorized', 'PSN rejected the NPSSO token. Generate a fresh one and try again.')
  }
}

export const psnAdapter: PlatformAdapter = {
  platform: 'psn',
  label: 'PlayStation',
  hasServerCredentials: () => Boolean(process.env.PSN_NPSSO),

  async resolve(onlineId, credentials) {
    const auth = await authorize(credentials)
    try {
      const { profile } = await getProfileFromUserName(auth, onlineId.trim())
      return {
        platformUserId: profile.accountId,
        gamertag: profile.onlineId,
        avatarUrl: profile.avatarUrls?.[0]?.avatarUrl ?? null,
        profile: {
          plus: Boolean(profile.plus),
          aboutMe: profile.aboutMe,
          verified: profile.isOfficiallyVerified,
        },
      }
    } catch {
      throw new PlatformError('not_found', 'No PSN profile matches that Online ID')
    }
  },

  async fetchStats(accountId, credentials) {
    const auth = await authorize(credentials)
    try {
      const summary = await getUserTrophyProfileSummary(auth, accountId)
      const earned = summary.earnedTrophies
      const total = earned.bronze + earned.silver + earned.gold + earned.platinum
      return {
        metric: 'psn:trophies_earned',
        value: total,
        raw: { trophyLevel: summary.trophyLevel, tier: summary.tier, earned },
      }
    } catch {
      throw new PlatformError('upstream', 'Could not read PSN trophy summary (profile may be private)')
    }
  },
}
