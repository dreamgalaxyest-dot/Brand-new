import 'server-only'
import { eq, inArray, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { policyAcceptances, userSettings, type NotificationPrefs } from '@/lib/db/schema'
import { POLICY_VERSIONS, type PolicyStatus } from '@/lib/policies'
import { HttpError } from '@/lib/session'

export const DEFAULT_PREFS: NotificationPrefs = {
  inApp: { matchAlerts: true, payouts: true, announcements: true },
  email: { matchAlerts: true, payouts: true, announcements: false },
}

export const PREF_GROUPS = ['inApp', 'email'] as const
export const PREF_KEYS = ['matchAlerts', 'payouts', 'announcements'] as const

export function mergePrefs(stored: Partial<NotificationPrefs> | null | undefined): NotificationPrefs {
  return {
    inApp: { ...DEFAULT_PREFS.inApp, ...(stored?.inApp ?? {}) },
    email: { ...DEFAULT_PREFS.email, ...(stored?.email ?? {}) },
  }
}

export async function getPrefs(userId: string): Promise<NotificationPrefs> {
  const [row] = await db.select({ prefs: userSettings.prefs }).from(userSettings).where(eq(userSettings.userId, userId)).limit(1)
  return mergePrefs(row?.prefs)
}

export async function getPrefsMany(userIds: string[]): Promise<Map<string, NotificationPrefs>> {
  const result = new Map<string, NotificationPrefs>()
  if (!userIds.length) return result
  const rows = await db
    .select({ userId: userSettings.userId, prefs: userSettings.prefs })
    .from(userSettings)
    .where(inArray(userSettings.userId, userIds))
  for (const row of rows) result.set(row.userId, mergePrefs(row.prefs))
  return result
}

/** Only the allowlisted group/key pairs are read; anything else in the body is ignored. */
export function validatePrefsInput(raw: unknown): Partial<NotificationPrefs> {
  if (!raw || typeof raw !== 'object') throw new HttpError(400, 'Invalid preferences.')
  const body = raw as Record<string, unknown>
  const out: Record<string, Record<string, boolean>> = {}
  for (const group of PREF_GROUPS) {
    const value = body[group]
    if (value === undefined) continue
    if (!value || typeof value !== 'object') throw new HttpError(400, 'Invalid preferences.')
    for (const key of PREF_KEYS) {
      const flag = (value as Record<string, unknown>)[key]
      if (flag === undefined) continue
      if (typeof flag !== 'boolean') throw new HttpError(400, 'Preferences must be on or off.')
      out[group] = { ...(out[group] ?? {}), [key]: flag }
    }
  }
  if (!Object.keys(out).length) throw new HttpError(400, 'Nothing to update.')
  return out as Partial<NotificationPrefs>
}

export async function savePrefs(userId: string, patch: Partial<NotificationPrefs>): Promise<NotificationPrefs> {
  const next = mergePrefs(await getPrefs(userId))
  for (const group of PREF_GROUPS) Object.assign(next[group], patch[group] ?? {})
  await db
    .insert(userSettings)
    .values({ userId, prefs: next })
    .onConflictDoUpdate({ target: userSettings.userId, set: { prefs: next, updatedAt: sql`now()` } })
  return next
}

export async function getPolicyStatus(userId: string): Promise<PolicyStatus> {
  const [row] = await db.select().from(userSettings).where(eq(userSettings.userId, userId)).limit(1)
  const accepted = {
    terms: row?.termsAcceptedVersion ?? null,
    privacy: row?.privacyAcceptedVersion ?? null,
    fairPlay: row?.fairPlayAcceptedVersion ?? null,
  }
  return {
    current: POLICY_VERSIONS,
    accepted,
    acceptedAt: row?.acceptedAt?.toISOString() ?? null,
    needsAcceptance:
      accepted.terms !== POLICY_VERSIONS.terms ||
      accepted.privacy !== POLICY_VERSIONS.privacy ||
      accepted.fairPlay !== POLICY_VERSIONS.fairPlay,
  }
}

/** Records acceptance of the current versions, keeping an append-only history alongside the user's latest state. */
export async function acceptPolicies(userId: string, meta: { ip: string | null; userAgent: string | null }): Promise<void> {
  const now = new Date()
  const ip = meta.ip?.slice(0, 64) ?? null
  const userAgent = meta.userAgent?.slice(0, 300) ?? null
  const values = {
    termsAcceptedVersion: POLICY_VERSIONS.terms,
    privacyAcceptedVersion: POLICY_VERSIONS.privacy,
    fairPlayAcceptedVersion: POLICY_VERSIONS.fairPlay,
    acceptedAt: now,
    acceptedIp: ip,
    acceptedUserAgent: userAgent,
    updatedAt: now,
  }
  await db.transaction(async (tx) => {
    await tx.insert(userSettings).values({ userId, ...values }).onConflictDoUpdate({ target: userSettings.userId, set: values })
    await tx.insert(policyAcceptances).values({
      userId,
      termsVersion: POLICY_VERSIONS.terms,
      privacyVersion: POLICY_VERSIONS.privacy,
      fairPlayVersion: POLICY_VERSIONS.fairPlay,
      acceptedAt: now,
      ip,
      userAgent,
    })
  })
}
