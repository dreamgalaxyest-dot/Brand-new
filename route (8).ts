import { errorResponse, HttpError, requireUser } from '@/lib/session'
import { statHistory } from '@/lib/linked-accounts'

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser()
    const id = Number((await params).id)
    if (!Number.isInteger(id)) throw new HttpError(400, 'Invalid account id')
    return Response.json({ history: await statHistory(user.id, id) })
  } catch (error) {
    return errorResponse(error)
  }
}
