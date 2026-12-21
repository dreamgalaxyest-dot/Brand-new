'use server'

import { and, eq, sql } from 'drizzle-orm'
import { revalidatePath } from 'next/cache'
import { db } from '@/lib/db'
import { linkedAccounts, statSnapshots } from '@/lib/db/schema'
import { getSessionUserId } from '@/lib/linked-accounts'
import { isPlatformId, normalizeGamertag } from '@/lib/platforms'

export type LinkActionState = { error?: string; ok?: boolean }

export async function linkAccount(_prev: LinkActionState, formData: FormData): Promise<LinkActionState> {
  const userId = await getSessionUserId()
  if (!userId) return { error: 'Sign in to link accounts.' }

  const platform = formData.get('platform')
  const rawTag = formData.get('gamertag')
  if (!isPlatformId(platform) || typeof rawTag !== 'string' || rawTag.length > 200) {
    return { error: 'Invalid request.' }
  }

  const result = normalizeGamertag(platform, rawTag)
  if ('error' in result) return { error: result.error }

  try {
    const now = new Date()
    const outcome = await db.transaction(async (tx) => {
      // Serializes concurrent link requests for the same user + platform so double submits can't create duplicates.
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`linked_accounts:${userId}:${platform}`}))`)
      const existing = await tx
        .select({ id: linkedAccounts.id })
        .from(linkedAccounts)
        .where(and(eq(linkedAccounts.userId, userId), eq(linkedAccounts.platform, platform)))
        .limit(1)

      if (existing.length > 0) return 'exists' as const

      await tx.insert(linkedAccounts).values({
        userId,
        platform,
        gamertag: result.value,
        status: 'pending',
        createdAt: now,
        updatedAt: now,
      })
      return 'created' as const
    })

    if (outcome === 'exists') return { error: 'This platform is already linked. Unlink it first to change it.' }
  } catch (err) {
    console.error('[linked-accounts] link failed', err)
    return { error: 'Could not link the account. Please try again.' }
  }

  revalidatePath('/profile')
  return { ok: true }
}

export async function unlinkAccount(_prev: LinkActionState, formData: FormData): Promise<LinkActionState> {
  const userId = await getSessionUserId()
  if (!userId) return { error: 'Sign in to manage linked accounts.' }

  const platform = formData.get('platform')
  if (!isPlatformId(platform)) return { error: 'Invalid request.' }

  try {
    await db.transaction(async (tx) => {
      const owned = await tx
        .select({ id: linkedAccounts.id })
        .from(linkedAccounts)
        .where(and(eq(linkedAccounts.userId, userId), eq(linkedAccounts.platform, platform)))

      for (const { id } of owned) {
        await tx
          .delete(statSnapshots)
          .where(and(eq(statSnapshots.linkedAccountId, id), eq(statSnapshots.userId, userId)))
        await tx.delete(linkedAccounts).where(and(eq(linkedAccounts.id, id), eq(linkedAccounts.userId, userId)))
      }
    })
  } catch (err) {
    console.error('[linked-accounts] unlink failed', err)
    return { error: 'Could not unlink the account. Please try again.' }
  }

  revalidatePath('/profile')
  return { ok: true }
}
