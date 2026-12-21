import { timingSafeEqual } from 'node:crypto'
import { getMatch } from '@/lib/bracket'
import { canActOnMatch, errorResponse, getSessionUser, HttpError } from '@/lib/session'
import { concludeAndVerify, MatchStateError } from '@/lib/verification'

export const maxDuration = 60

function hasServiceSecret(request: Request) {
  const expected = process.env.MATCH_VERIFICATION_SECRET
  const provided = request.headers.get('x-verification-secret')
  if (!expected || !provided) return false
  const a = Buffer.from(expected)
  const b = Buffer.from(provided)
  return a.length === b.length && timingSafeEqual(a, b)
}

/**
 * Called when a match concludes — by a participant/admin from the UI, or by a
 * game server / cron using the MATCH_VERIFICATION_SECRET header.
 */
export async function POST(request: Request, { params }: { params: Promise<{ matchId: string }> }) {
  try {
    const { matchId } = await params
    const match = await getMatch(matchId)
    if (!match) throw new HttpError(404, 'Match not found')

    if (!hasServiceSecret(request)) {
      const user = await getSessionUser()
      if (!user) throw new HttpError(401, 'Sign in required')
      if (!canActOnMatch(user, match)) throw new HttpError(403, 'Only match participants can report results')
    }

    const body = (await request.json().catch(() => null)) as { scoreA?: unknown; scoreB?: unknown } | null
    const scoreA = Number(body?.scoreA)
    const scoreB = Number(body?.scoreB)
    const valid = (n: number) => Number.isInteger(n) && n >= 0 && n <= 99
    if (!valid(scoreA) || !valid(scoreB)) throw new HttpError(400, 'Scores must be whole numbers between 0 and 99')

    const report = await concludeAndVerify(matchId, scoreA, scoreB)
    return Response.json({ report })
  } catch (error) {
    if (error instanceof MatchStateError) return Response.json({ error: error.message }, { status: 409 })
    return errorResponse(error)
  }
}
