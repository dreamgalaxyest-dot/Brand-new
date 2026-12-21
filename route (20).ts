import { isFirebaseConfigured } from '@/lib/firebase'
import { subscribeNotifications } from '@/lib/notifications'
import { errorResponse, requireUser } from '@/lib/session'
import { sseResponse } from '@/lib/sse'

export const dynamic = 'force-dynamic'
export const maxDuration = 300

/** Server-Sent Events feed backed by Firestore `onSnapshot`: pushes the user's notifications the moment they change. */
export async function GET(request: Request) {
  try {
    const user = await requireUser()
    if (!isFirebaseConfigured()) return Response.json({ error: 'Firestore is not configured yet.' }, { status: 503 })
    return sseResponse(request, (send) =>
      subscribeNotifications(
        user.id,
        (feed) => send('snapshot', feed),
        (error) => {
          console.error('[notifications] snapshot listener failed', error)
          send('error', { message: 'Live notifications are unavailable.' })
        },
      ),
    )
  } catch (error) {
    return errorResponse(error)
  }
}
