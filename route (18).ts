import { listNotifications } from '@/lib/notifications'
import { errorResponse, requireUser } from '@/lib/session'

export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    const user = await requireUser()
    return Response.json(await listNotifications(user.id), { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    return errorResponse(error)
  }
}
