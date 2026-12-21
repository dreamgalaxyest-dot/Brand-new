import { isFirebaseConfigured } from '@/lib/firebase'
import { subscribeBooking } from '@/lib/queue'
import { errorResponse, requireUser } from '@/lib/session'
import { sseResponse } from '@/lib/sse'

export const dynamic = 'force-dynamic'
export const maxDuration = 300

/** Tells a searching player the moment they are paired, straight from a Firestore `onSnapshot` listener. */
export async function GET(request: Request) {
  try {
    const user = await requireUser()
    if (!isFirebaseConfigured()) return Response.json({ error: 'Firestore is not configured yet.' }, { status: 503 })
    return sseResponse(request, (send) =>
      subscribeBooking(
        user.id,
        (matchId) => send('booking', { matchId }),
        (error) => {
          console.error('[queue] booking listener failed', error)
          send('error', { message: 'Live matchmaking updates are unavailable.' })
        },
      ),
    )
  } catch (error) {
    return errorResponse(error)
  }
}
