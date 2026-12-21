import { acceptPolicies, getPolicyStatus } from '@/lib/user-settings'
import { HttpError, errorResponse, requireUser } from '@/lib/session'

export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  try {
    const user = await requireUser()
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
    if (!body || body.terms !== true || body.privacy !== true || body.fairPlay !== true) {
      throw new HttpError(400, 'You must authorize all three documents to continue.')
    }
    const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || request.headers.get('x-real-ip')
    await acceptPolicies(user.id, { ip: ip || null, userAgent: request.headers.get('user-agent') })
    return Response.json(await getPolicyStatus(user.id))
  } catch (error) {
    return errorResponse(error)
  }
}
