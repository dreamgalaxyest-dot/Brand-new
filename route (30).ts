import { getPrefs, savePrefs, validatePrefsInput } from '@/lib/user-settings'
import { errorResponse, requireUser } from '@/lib/session'

export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    const user = await requireUser()
    return Response.json({ prefs: await getPrefs(user.id) }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    return errorResponse(error)
  }
}

export async function PATCH(request: Request) {
  try {
    const user = await requireUser()
    const body = await request.json().catch(() => null)
    return Response.json({ prefs: await savePrefs(user.id, validatePrefsInput(body)) })
  } catch (error) {
    return errorResponse(error)
  }
}
