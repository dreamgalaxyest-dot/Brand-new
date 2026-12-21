import 'server-only'
import { drizzle } from 'drizzle-orm/node-postgres'
import { bigserial, boolean, jsonb, pgTable, text, timestamp } from 'drizzle-orm/pg-core'
import { Pool } from 'pg'
import { resolveConnectionString } from '@/lib/db/connection'

// Mirrors the live `stream_peers` and `signaling_messages` tables created by the signaling PR.
// When that PR lands, point these imports at its shared `lib/db` client and schema instead.
export const streamPeers = pgTable('stream_peers', {
  peerId: text('peerId').primaryKey(),
  matchId: text('matchId').notNull(),
  userId: text('userId'),
  displayName: text('displayName').notNull(),
  role: text('role').notNull(),
  streamKind: text('streamKind').notNull(),
  muted: boolean('muted').notNull(),
  joinedAt: timestamp('joinedAt', { withTimezone: true }).notNull(),
  lastSeen: timestamp('lastSeen', { withTimezone: true }).notNull(),
})

export const signalingMessages = pgTable('signaling_messages', {
  id: bigserial('id', { mode: 'number' }).primaryKey(),
  matchId: text('matchId').notNull(),
  fromPeer: text('fromPeer').notNull(),
  toPeer: text('toPeer').notNull(),
  type: text('type').notNull(),
  payload: jsonb('payload').notNull(),
  createdAt: timestamp('createdAt', { withTimezone: true }).notNull(),
})

const globalForDb = globalThis as unknown as { livePool?: Pool }

function getPool() {
  const connectionString = resolveConnectionString()
  if (!connectionString) throw new SignalingUnavailableError()
  globalForDb.livePool ??= new Pool({ connectionString, max: 5 })
  return globalForDb.livePool
}

export class SignalingUnavailableError extends Error {
  constructor() {
    super('Signaling database is not configured')
  }
}

export function getDb() {
  return drizzle(getPool())
}
