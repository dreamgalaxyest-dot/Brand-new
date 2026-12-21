import { getQueueSnapshot } from '@/lib/queue'
import { errorResponse, getSessionUser } from '@/lib/session'

export const dynamic = 'force-dynamic'

/** Polled by the open page: doubles as the online heartbeat and as the fallback if the live stream drops. */
export async function GET() {
  try {
    const user = await getSessionUser()
    const snapshot = await getQueueSnapshot(user?.id, true)
    return Response.json(snapshot, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    return errorResponse(error)
  }
}
