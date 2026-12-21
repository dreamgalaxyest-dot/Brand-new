import { headers } from 'next/headers'
import { auth } from '@/lib/auth'
import { HttpError, errorResponse, requireUser } from '@/lib/session'

export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  try {
    await requireUser()
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
    const currentPassword = typeof body?.currentPassword === 'string' ? body.currentPassword : ''
    const newPassword = typeof body?.newPassword === 'string' ? body.newPassword : ''
    const confirmPassword = typeof body?.confirmPassword === 'string' ? body.confirmPassword : ''
    if (!currentPassword) throw new HttpError(400, 'Enter your current password.')
    if (newPassword.length < 8 || newPassword.length > 128) throw new HttpError(400, 'New password must be 8-128 characters.')
    if (newPassword !== confirmPassword) throw new HttpError(400, 'New passwords do not match.')
    if (newPassword === currentPassword) throw new HttpError(400, 'Choose a password you have not used here.')
    try {
      await auth.api.changePassword({
        body: { currentPassword, newPassword, revokeOtherSessions: true },
        headers: await headers(),
      })
    } catch {
      throw new HttpError(403, 'Your current password is not correct.')
    }
    return Response.json({ ok: true })
  } catch (error) {
    return errorResponse(error)
  }
}
