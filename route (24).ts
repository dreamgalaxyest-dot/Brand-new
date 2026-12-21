import { getAutoMatchFor, subscribeAutoMatch } from '@/lib/queue'
import { HttpError, errorResponse, requireUser } from '@/lib/session'
import { sseResponse } from '@/lib/sse'

export const dynamic = 'force-dynamic'
export const maxDuration = 300

/** Live lobby status for a player who belongs to the match. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser()
    const { id } = await params
    if (!(await getAutoMatchFor(user.id, id))) throw new HttpError(404, 'Match not found.')
    return sseResponse(request, (send) =>
      subscribeAutoMatch(
        id,
        (match) => send('match', match),
        (error) => {
          console.error('[queue] lobby listener failed', error)
          send('error', { message: 'Live lobby updates are unavailable.' })
        },
      ),
    )
  } catch (error) {
    return errorResponse(error)
  }
}
