import { errorResponse, HttpError, requireUser } from '@/lib/session'
import { syncAccount } from '@/lib/linked-accounts'
import { PlatformError } from '@/lib/platform-adapters'

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser()
    const id = Number((await params).id)
    if (!Number.isInteger(id)) throw new HttpError(400, 'Invalid account id')
    const account = await syncAccount(user.id, id)
    if (!account) throw new HttpError(404, 'Account not found')
    return Response.json({ account })
  } catch (error) {
    if (error instanceof PlatformError) {
      return Response.json({ error: error.message, code: error.code }, { status: 502 })
    }
    return errorResponse(error)
  }
}
