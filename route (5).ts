import { getAccountLock } from '@/lib/account-lock'
import { listLoansOwed, listOffersAwaiting } from '@/lib/extra-backing'
import { errorResponse, getSessionUser } from '@/lib/session'

export const dynamic = 'force-dynamic'

/** Everything the signed-in player must act on: offers to answer, repayments due, and any account lock. */
export async function GET() {
  try {
    const user = await getSessionUser()
    if (!user) return Response.json({ pending: [], loans: [], locked: false, overdueCents: 0 }, { headers: { 'Cache-Control': 'no-store' } })
    const [pending, loans, lock] = await Promise.all([
      listOffersAwaiting(user.id),
      listLoansOwed(user.id),
      getAccountLock(user.id).catch(() => ({ locked: false, overdueCents: 0, overdueCount: 0 })),
    ])
    return Response.json(
      {
        pending,
        loans: loans.filter((l) => l.status !== 'paid'),
        locked: lock.locked,
        overdueCents: lock.overdueCents,
      },
      { headers: { 'Cache-Control': 'no-store' } },
    )
  } catch (error) {
    return errorResponse(error)
  }
}
