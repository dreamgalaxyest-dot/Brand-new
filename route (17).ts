import { markNotificationRead } from '@/lib/notifications'
import { HttpError, errorResponse, requireUser } from '@/lib/session'

export async function PATCH(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser()
    const { id } = await params
    if (!/^[A-Za-z0-9]{1,40}$/.test(id)) throw new HttpError(400, 'Invalid notification.')
    if (!(await markNotificationRead(user.id, id))) throw new HttpError(404, 'Notification not found.')
    return Response.json({ ok: true })
  } catch (error) {
    return errorResponse(error)
  }
}
