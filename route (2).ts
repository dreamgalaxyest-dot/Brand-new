import { cancelMatch, getCancelImpact, validateCancelReason } from '@/lib/match-cancellation'
import { requireStaffRole } from '@/lib/roles'
import { HttpError, errorResponse, requireUser } from '@/lib/session'

export const dynamic = 'force-dynamic'

/** Impact summary shown in the confirmation dialog before anything changes. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser()
    await requireStaffRole(user, 'moderation')
    const { id } = await params
    return Response.json(await getCancelImpact(id), { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    return errorResponse(error)
  }
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser()
    await requireStaffRole(user, 'moderation')
    const { id } = await params
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
    if (!body || body.confirm !== true) throw new HttpError(400, 'Confirm the cancellation to continue.')
    const result = await cancelMatch(user, id, validateCancelReason(body.reason))
    return Response.json({ ok: true, ...result })
  } catch (error) {
    return errorResponse(error)
  }
}
