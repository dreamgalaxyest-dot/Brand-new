import 'server-only'
import { eq } from 'drizzle-orm'
import { headers } from 'next/headers'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { linkedAccounts, notifications, policyAcceptances, user, userSettings } from '@/lib/db/schema'
import { firestore, isFirebaseConfigured } from '@/lib/firebase'
import { deleteNotificationsFor } from '@/lib/notifications'
import { HttpError } from '@/lib/session'

const ACTIVE = ['crowdfunding', 'funded', 'live']

/** Re-authenticates the signed-in user. Throws 403 on a wrong password without touching the session. */
export async function verifyCurrentPassword(password: unknown): Promise<void> {
  if (typeof password !== 'string' || !password) throw new HttpError(400, 'Enter your current password.')
  try {
    await auth.api.verifyPassword({ body: { password }, headers: await headers() })
  } catch {
    throw new HttpError(403, 'That password is not correct.')
  }
}

/** Reasons the account cannot be removed yet: money or other players still depend on it. */
export async function findDeletionBlockers(userId: string): Promise<string[]> {
  if (!isFirebaseConfigured()) return []
  const fs = firestore()
  const blockers: string[] = []

  const active = await fs.collection('scheduledMatches').where('status', 'in', ACTIVE).get()
  const involved = active.docs.filter((d) => {
    const data = d.data()
    return data.hostId === userId || (Array.isArray(data.playerIds) && data.playerIds.includes(userId))
  })
  if (involved.length) {
    blockers.push(
      `Playing in ${involved.length} open match${involved.length === 1 ? '' : 'es'}. Leave or finish ${involved.length === 1 ? 'it' : 'them'} first.`,
    )
  }

  if (active.docs.length) {
    const pledges = await fs.getAll(...active.docs.map((d) => d.ref.collection('backers').doc(userId)))
    const open = pledges.filter((s) => s.exists && s.data()?.payment !== 'refunded').length
    if (open) blockers.push(`Backing ${open} open match${open === 1 ? '' : 'es'} with funds in escrow.`)
  }

  const loans = await fs.collection('extraLedger').where('backerId', '==', userId).where('kind', '==', 'loan').limit(100).get()
  const owedToYou = loans.docs.filter((d) => d.data().status === 'open').length
  if (owedToYou) blockers.push(`${owedToYou} extra-backing loan${owedToYou === 1 ? ' is' : 's are'} still being repaid to you.`)
  const debts = await fs.collection('extraLedger').where('playerId', '==', userId).where('kind', '==', 'loan').limit(100).get()
  const youOwe = debts.docs.filter((d) => d.data().status === 'open').length
  if (youOwe) blockers.push(`You still owe ${youOwe} extra-backing loan${youOwe === 1 ? '' : 's'}.`)

  return blockers
}

/**
 * Anonymizes personal records and removes the login. Wallet, escrow, rating and audit ledgers are kept
 * and reference only the opaque user id, so financial history stays intact.
 */
export async function eraseAccount(userId: string): Promise<void> {
  const anonymousTag = `deleted_${userId.slice(0, 8).toLowerCase().replace(/[^a-z0-9]/g, '')}`

  if (isFirebaseConfigured()) {
    const fs = firestore()
    const now = new Date()
    const userRef = fs.collection('users').doc(userId)
    const snap = await userRef.get()
    const oldTag = snap.exists ? String(snap.data()?.tag ?? '') : ''
    const batch = fs.batch()
    if (oldTag) batch.delete(fs.collection('usernames').doc(oldTag.toLowerCase()))
    batch.set(
      userRef,
      {
        userId,
        deleted: true,
        deletedAt: now,
        tag: anonymousTag,
        displayName: 'Deleted user',
        bio: '',
        city: '',
        state: '',
        twitch: '',
        youtube: '',
        mainGame: '',
        avatar: 'nova',
        updatedAt: now,
      },
      { merge: false },
    )
    batch.delete(fs.collection('staff').doc(userId))
    await batch.commit()
    await deleteNotificationsFor(userId).catch((error) => console.error('[account-deletion] notification cleanup failed', error))

    const finished = await fs.collection('scheduledMatches').where('playerIds', 'array-contains', userId).limit(200).get()
    await Promise.all(
      finished.docs.map(async (doc) => {
        if (ACTIVE.includes(String(doc.data().status))) return
        const players = Array.isArray(doc.data().players) ? doc.data().players : []
        await doc.ref.update({
          players: players.map((p: { id?: string; name?: string }) => (p.id === userId ? { ...p, name: 'Deleted user' } : p)),
        })
      }),
    )
  }

  await db.transaction(async (tx) => {
    await tx.delete(notifications).where(eq(notifications.userId, userId))
    await tx.delete(userSettings).where(eq(userSettings.userId, userId))
    await tx.delete(linkedAccounts).where(eq(linkedAccounts.userId, userId))
    // Keep which versions were accepted and when, drop the network metadata.
    await tx.update(policyAcceptances).set({ ip: null, userAgent: null }).where(eq(policyAcceptances.userId, userId))
    // Sessions and credential rows cascade from the auth user, which revokes every active login.
    await tx.delete(user).where(eq(user.id, userId))
  })
}
