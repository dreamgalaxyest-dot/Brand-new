import { eraseAccount, findDeletionBlockers, verifyCurrentPassword } from '@/lib/account-deletion'
import { logAudit } from '@/lib/audit'
import { isAdmin, HttpError, errorResponse, requireUser } from '@/lib/session'

export const dynamic = 'force-dynamic'

/** Lets the settings screen show blockers before the user types anything. */
export async function GET() {
  try {
    const user = await requireUser()
    return Response.json({ blockers: await findDeletionBlockers(user.id) }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    return errorResponse(error)
  }
}

export async function DELETE(request: Request) {
  try {
    const user = await requireUser()
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
    if (!body || body.confirmation !== 'DELETE') throw new HttpError(400, 'Type DELETE to confirm.')
    if (isAdmin(user)) throw new HttpError(400, 'Admin accounts cannot be self-deleted. Remove the email from ADMIN_EMAILS first.')
    await verifyCurrentPassword(body.password)
    const blockers = await findDeletionBlockers(user.id)
    if (blockers.length) return Response.json({ error: 'Resolve these before deleting your account.', blockers }, { status: 409 })
    await logAudit(user, 'account.self_delete', { userId: user.id })
    await eraseAccount(user.id)
    return Response.json({ ok: true, redirect: '/sign-in' })
  } catch (error) {
    return errorResponse(error)
  }
}
