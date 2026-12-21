import { isMatchKind, isOverrideAction, overrideMatch } from '@/lib/match-overrides'
import { requireStaffRole } from '@/lib/roles'
import { HttpError, errorResponse, requireUser } from '@/lib/session'

export const dynamic = 'force-dynamic'

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser()
    await requireStaffRole(user, 'moderation')
    const { id } = await params
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
    if (!body || !isMatchKind(body.kind) || !isOverrideAction(body.action)) throw new HttpError(400, 'Invalid request.')
    if (body.action === 'delete' && body.confirm !== true) throw new HttpError(400, 'Confirm the deletion to continue.')
    const result = await overrideMatch(user, body.kind, id, body.action)
    return Response.json({ ok: true, ...result })
  } catch (error) {
    return errorResponse(error)
  }
}
