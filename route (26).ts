import { getIdentityStatus, verifyIdentity } from '@/lib/identity'
import { errorResponse, requireUser } from '@/lib/session'

export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    const user = await requireUser()
    return Response.json(await getIdentityStatus(user.id), { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    return errorResponse(error)
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireUser()
    const body = (await request.json().catch(() => ({}))) as { ssn?: unknown }
    return Response.json(await verifyIdentity(user.id, body.ssn), { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    return errorResponse(error)
  }
}
