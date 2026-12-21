import { getReciprocity } from '@/lib/extra-backing'
import { errorResponse, getSessionUser } from '@/lib/session'

export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    const user = await getSessionUser()
    if (!user) return Response.json({ items: [] }, { headers: { 'Cache-Control': 'no-store' } })
    const items = await getReciprocity(user.id)
    return Response.json({ items }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    return errorResponse(error)
  }
}
