import { errorResponse, HttpError, requireUser } from '@/lib/session'
import { linkAccount, listPublicLinkedAccounts } from '@/lib/linked-accounts'
import { adapters, PlatformError, type Platform } from '@/lib/platform-adapters'
import { PLATFORM_IDS } from '@/lib/platforms'

export async function GET() {
  try {
    const user = await requireUser()
    const accounts = await listPublicLinkedAccounts(user.id)
    const platforms = PLATFORM_IDS.map((p) => ({
      platform: p,
      label: adapters[p].label,
      serverConfigured: adapters[p].hasServerCredentials(),
    }))
    return Response.json({ accounts, platforms })
  } catch (error) {
    return errorResponse(error)
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireUser()
    const body = (await request.json().catch(() => null)) as {
      platform?: string
      gamertag?: string
      credentials?: { apiKey?: string; npsso?: string }
    } | null

    const platform = body?.platform as Platform
    const gamertag = body?.gamertag?.trim() ?? ''
    if (!(PLATFORM_IDS as readonly string[]).includes(platform)) throw new HttpError(400, 'Unknown platform')
    if (gamertag.length < 2 || gamertag.length > 64) throw new HttpError(400, 'Enter a valid gamertag')

    const account = await linkAccount(user.id, platform, gamertag, body?.credentials)
    return Response.json({ account }, { status: 201 })
  } catch (error) {
    if (error instanceof PlatformError) {
      const status = error.code === 'not_found' ? 404 : error.code === 'upstream' ? 502 : 422
      return Response.json({ error: error.message, code: error.code }, { status })
    }
    return errorResponse(error)
  }
}
