import { isFirebaseConfigured } from '@/lib/firebase'
import { subscribeAdminMatches } from '@/lib/match-overrides'
import { requireStaffRole } from '@/lib/roles'
import { errorResponse, requireUser } from '@/lib/session'
import { sseResponse } from '@/lib/sse'

export const dynamic = 'force-dynamic'
export const maxDuration = 300

/** Live match list for staff, pushed from Firestore `onSnapshot`. Non-staff never get a stream. */
export async function GET(request: Request) {
  try {
    const user = await requireUser()
    await requireStaffRole(user, 'moderation')
    if (!isFirebaseConfigured()) return Response.json({ error: 'Firestore is not configured yet.' }, { status: 503 })
    return sseResponse(request, (send) =>
      subscribeAdminMatches(
        (matches) => send('matches', matches),
        (error) => {
          console.error('[admin] match listener failed', error)
          send('error', { message: 'Live match updates are unavailable.' })
        },
      ),
    )
  } catch (error) {
    return errorResponse(error)
  }
}
