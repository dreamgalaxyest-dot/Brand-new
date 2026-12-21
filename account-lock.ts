import 'server-only'
import { firestore, isFirebaseConfigured } from '@/lib/firebase'
import { formatDollars } from '@/lib/progression'
import { HttpError } from '@/lib/session'

export type AccountLock = { locked: boolean; overdueCents: number; overdueCount: number }

const UNLOCKED: AccountLock = { locked: false, overdueCents: 0, overdueCount: 0 }

// Far above the offer limits so the lock never depends on which loans happen to be returned.
// Ordering by dueAt would need a composite index, so the ceiling is raised instead.
const MAX_OPEN_LOANS_READ = 500

/**
 * A player is locked while any interest-bearing extra backing is past its payback date and not yet
 * confirmed paid. The state is derived from the ledger on every check, so it clears the moment the
 * debt is settled and cannot drift out of sync with a stored flag.
 */
export async function getAccountLock(userId: string): Promise<AccountLock> {
  if (!isFirebaseConfigured()) return UNLOCKED
  const snap = await firestore()
    .collection('extraLedger')
    .where('playerId', '==', userId)
    .where('kind', '==', 'loan')
    .where('status', 'in', ['open', 'claimed'])
    .limit(MAX_OPEN_LOANS_READ)
    .get()
  const now = Date.now()
  let overdueCents = 0
  let overdueCount = 0
  for (const doc of snap.docs) {
    const d = doc.data()
    if ((d.dueAt?.toDate?.().getTime() ?? Infinity) < now) {
      overdueCents += Number(d.totalDueCents ?? 0)
      overdueCount += 1
    }
  }
  return { locked: overdueCount > 0, overdueCents, overdueCount }
}

/** Throws before a player can host, join or queue for a match while they have an overdue repayment. */
export async function assertNotLocked(userId: string): Promise<void> {
  const lock = await getAccountLock(userId)
  if (lock.locked) {
    throw new HttpError(
      403,
      `Your account is locked until your overdue repayment of ${formatDollars(lock.overdueCents)} is paid. Open your profile to settle it.`,
    )
  }
}
