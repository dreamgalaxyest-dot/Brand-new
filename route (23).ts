import { getBracketForViewer } from '@/lib/bracket'
import { errorResponse, getSessionUser } from '@/lib/session'

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params
    const viewer = await getSessionUser()
    return Response.json({ matches: await getBracketForViewer(id, viewer) }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    return errorResponse(error)
  }
}
