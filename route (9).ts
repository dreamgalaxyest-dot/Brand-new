import { errorResponse, HttpError, requireUser } from '@/lib/session'
import { unlinkAccount } from '@/lib/linked-accounts'

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser()
    const id = Number((await params).id)
    if (!Number.isInteger(id)) throw new HttpError(400, 'Invalid account id')
    const removed = await unlinkAccount(user.id, id)
    if (!removed) throw new HttpError(404, 'Account not found')
    return Response.json({ ok: true })
  } catch (error) {
    return errorResponse(error)
  }
}
