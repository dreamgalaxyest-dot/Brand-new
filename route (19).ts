import { markAllNotificationsRead } from '@/lib/notifications'
import { errorResponse, requireUser } from '@/lib/session'

export async function PATCH() {
  try {
    const user = await requireUser()
    return Response.json({ ok: true, updated: await markAllNotificationsRead(user.id) })
  } catch (error) {
    return errorResponse(error)
  }
}
