import { eq } from 'drizzle-orm'
import { eraseAccount, findDeletionBlockers } from '@/lib/account-deletion'
import { logAudit } from '@/lib/audit'
import { db } from '@/lib/db'
import { user as userTable } from '@/lib/db/schema'
import { isAdmin, HttpError, errorResponse, requireUser } from '@/lib/session'

export const dynamic = 'force-dynamic'

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requireUser()
    if (!isAdmin(actor)) throw new HttpError(403, 'Only admins can delete users.')
    const { id } = await params
    if (id === actor.id) throw new HttpError(400, 'You cannot delete your own admin account.')
    const [target] = await db.select().from(userTable).where(eq(userTable.id, id)).limit(1)
    if (!target) throw new HttpError(404, 'User not found.')
    if (isAdmin({ id: target.id, name: target.name, email: target.email })) {
      throw new HttpError(400, 'Admin accounts cannot be deleted here.')
    }
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
    const reason = typeof body?.reason === 'string' ? body.reason.trim().slice(0, 300) : ''
    const blockers = await findDeletionBlockers(id)
    if (blockers.length) return Response.json({ error: 'This user still has open matches or escrow.', blockers }, { status: 409 })
    // Logged before erasing so the entry exists even if cleanup is interrupted.
    await logAudit(actor, 'user.delete', { targetId: id, targetEmail: target.email, targetName: target.name, reason })
    await eraseAccount(id)
    return Response.json({ ok: true })
  } catch (error) {
    return errorResponse(error)
  }
}
