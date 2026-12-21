import 'server-only'
import { and, asc, desc, eq } from 'drizzle-orm'
import { headers } from 'next/headers'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { linkedAccounts, statSnapshots, type LinkedAccountRow } from '@/lib/db/schema'
import { decryptJson, encryptJson } from '@/lib/crypto'
import { getAdapter, PlatformError, type Platform, type PlatformCredentials, type StatSample } from '@/lib/platform-adapters'

export type PublicLinkedAccount = {
  id: number
  platform: Platform
  gamertag: string
  platformUserId: string | null
  avatarUrl: string | null
  profile: Record<string, unknown>
  status: string
  lastError: string | null
  lastSyncedAt: string | null
  hasCredentials: boolean
  latestStat: { metric: string; value: number; capturedAt: string } | null
}

export function credentialsFor(account: Pick<LinkedAccountRow, 'encryptedCredentials'>): PlatformCredentials {
  if (!account.encryptedCredentials) return {}
  try {
    return decryptJson<PlatformCredentials>(account.encryptedCredentials)
  } catch (error) {
    console.error('[accounts] could not decrypt credentials', error)
    return {}
  }
}

function sanitizeCredentials(input: PlatformCredentials | undefined): PlatformCredentials | null {
  if (!input) return null
  const clean: PlatformCredentials = {}
  if (typeof input.apiKey === 'string' && input.apiKey.trim()) clean.apiKey = input.apiKey.trim().slice(0, 512)
  if (typeof input.npsso === 'string' && input.npsso.trim()) clean.npsso = input.npsso.trim().slice(0, 512)
  return Object.keys(clean).length ? clean : null
}

async function toPublic(row: LinkedAccountRow): Promise<PublicLinkedAccount> {
  const [latest] = await db
    .select({ metric: statSnapshots.metric, value: statSnapshots.value, capturedAt: statSnapshots.capturedAt })
    .from(statSnapshots)
    .where(and(eq(statSnapshots.linkedAccountId, row.id), eq(statSnapshots.userId, row.userId)))
    .orderBy(desc(statSnapshots.capturedAt))
    .limit(1)

  return {
    id: row.id,
    platform: row.platform,
    gamertag: row.gamertag,
    platformUserId: row.platformUserId,
    avatarUrl: row.avatarUrl,
    profile: row.profile,
    status: row.status,
    lastError: row.lastError,
    lastSyncedAt: row.lastSyncedAt?.toISOString() ?? null,
    hasCredentials: Boolean(row.encryptedCredentials),
    latestStat: latest ? { ...latest, capturedAt: latest.capturedAt.toISOString() } : null,
  }
}

export async function listPublicLinkedAccounts(userId: string) {
  const rows = await db.select().from(linkedAccounts).where(eq(linkedAccounts.userId, userId))
  return Promise.all(rows.map(toPublic))
}

export async function recordSnapshot(account: LinkedAccountRow, sample: StatSample, matchId: string | null = null) {
  await db.insert(statSnapshots).values({
    userId: account.userId,
    linkedAccountId: account.id,
    platform: account.platform,
    matchId,
    metric: sample.metric,
    value: sample.value,
    raw: sample.raw,
  })
}

/** Resolves the gamertag against the platform, then stores it with encrypted credentials. */
export async function linkAccount(
  userId: string,
  platform: Platform,
  gamertag: string,
  rawCredentials?: PlatformCredentials,
) {
  const adapter = getAdapter(platform)
  const [existing] = await db
    .select()
    .from(linkedAccounts)
    .where(and(eq(linkedAccounts.userId, userId), eq(linkedAccounts.platform, platform)))

  const provided = sanitizeCredentials(rawCredentials)
  const credentials = provided ?? (existing ? credentialsFor(existing) : {})
  const resolved = await adapter.resolve(gamertag, credentials)

  const values = {
    gamertag: resolved.gamertag,
    platformUserId: resolved.platformUserId,
    avatarUrl: resolved.avatarUrl,
    profile: resolved.profile,
    encryptedCredentials: provided ? encryptJson(provided) : (existing?.encryptedCredentials ?? null),
    status: 'linked',
    lastError: null,
    lastSyncedAt: new Date(),
    updatedAt: new Date(),
  }

  const [row] = existing
    ? await db
        .update(linkedAccounts)
        .set(values)
        .where(and(eq(linkedAccounts.id, existing.id), eq(linkedAccounts.userId, userId)))
        .returning()
    : await db
        .insert(linkedAccounts)
        .values({ userId, platform, ...values })
        .returning()

  // Baseline snapshot so the first concluded match has something to diff against.
  try {
    await recordSnapshot(row, await adapter.fetchStats(resolved.platformUserId, credentials))
  } catch (error) {
    await markError(row, error)
  }

  return toPublic(row)
}

export async function syncAccount(userId: string, accountId: number) {
  const [row] = await db
    .select()
    .from(linkedAccounts)
    .where(and(eq(linkedAccounts.id, accountId), eq(linkedAccounts.userId, userId)))
  if (!row) return null
  if (!row.platformUserId) throw new PlatformError('not_found', 'Account has no resolved platform id')

  const adapter = getAdapter(row.platform)
  const credentials = credentialsFor(row)
  try {
    const resolved = await adapter.resolve(row.platformUserId, credentials).catch(() => null)
    const sample = await adapter.fetchStats(row.platformUserId, credentials)
    await recordSnapshot(row, sample)
    const [updated] = await db
      .update(linkedAccounts)
      .set({
        ...(resolved ? { gamertag: resolved.gamertag, avatarUrl: resolved.avatarUrl, profile: resolved.profile } : {}),
        status: 'linked',
        lastError: null,
        lastSyncedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(and(eq(linkedAccounts.id, row.id), eq(linkedAccounts.userId, userId)))
      .returning()
    return toPublic(updated)
  } catch (error) {
    await markError(row, error)
    throw error
  }
}

export async function unlinkAccount(userId: string, accountId: number) {
  await db.delete(statSnapshots).where(and(eq(statSnapshots.linkedAccountId, accountId), eq(statSnapshots.userId, userId)))
  const deleted = await db
    .delete(linkedAccounts)
    .where(and(eq(linkedAccounts.id, accountId), eq(linkedAccounts.userId, userId)))
    .returning({ id: linkedAccounts.id })
  return deleted.length > 0
}

export async function statHistory(userId: string, accountId: number, limit = 30) {
  const rows = await db
    .select({
      metric: statSnapshots.metric,
      value: statSnapshots.value,
      matchId: statSnapshots.matchId,
      capturedAt: statSnapshots.capturedAt,
    })
    .from(statSnapshots)
    .where(and(eq(statSnapshots.linkedAccountId, accountId), eq(statSnapshots.userId, userId)))
    .orderBy(desc(statSnapshots.capturedAt))
    .limit(limit)
  return rows.reverse().map((r) => ({ ...r, capturedAt: r.capturedAt.toISOString() }))
}

async function markError(row: LinkedAccountRow, error: unknown) {
  const message = error instanceof PlatformError ? error.message : 'Platform sync failed'
  await db
    .update(linkedAccounts)
    .set({ status: 'error', lastError: message, updatedAt: new Date() })
    .where(and(eq(linkedAccounts.id, row.id), eq(linkedAccounts.userId, row.userId)))
}

export type LinkedAccountView = {
  platform: string
  gamertag: string
  avatarUrl: string | null
  status: string | null
  lastError: string | null
  lastSyncedAt: string | null
  createdAt: string | null
}

export async function getSessionUserId(): Promise<string | null> {
  const session = await auth.api.getSession({ headers: await headers() })
  return session?.user?.id ?? null
}

/** Never selects encryptedCredentials or raw profile data; only display-safe fields leave the server. */
export async function listLinkedAccounts(userId: string): Promise<LinkedAccountView[]> {
  const rows = await db
    .select({
      platform: linkedAccounts.platform,
      gamertag: linkedAccounts.gamertag,
      avatarUrl: linkedAccounts.avatarUrl,
      status: linkedAccounts.status,
      lastError: linkedAccounts.lastError,
      lastSyncedAt: linkedAccounts.lastSyncedAt,
      createdAt: linkedAccounts.createdAt,
    })
    .from(linkedAccounts)
    .where(eq(linkedAccounts.userId, userId))
    .orderBy(asc(linkedAccounts.createdAt))

  return rows.map((r) => ({
    ...r,
    lastSyncedAt: r.lastSyncedAt?.toISOString() ?? null,
    createdAt: r.createdAt?.toISOString() ?? null,
  }))
}
