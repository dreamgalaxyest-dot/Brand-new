import {
  bigserial,
  boolean,
  doublePrecision,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core'

// --- Better Auth tables (camelCase columns match Better Auth defaults) ------

export const user = pgTable('user', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: boolean('emailVerified').notNull().default(false),
  image: text('image'),
  createdAt: timestamp('createdAt').notNull().defaultNow(),
  updatedAt: timestamp('updatedAt').notNull().defaultNow(),
})

export const session = pgTable('session', {
  id: text('id').primaryKey(),
  expiresAt: timestamp('expiresAt', { withTimezone: true }).notNull(),
  token: text('token').notNull().unique(),
  createdAt: timestamp('createdAt', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updatedAt', { withTimezone: true }).notNull().defaultNow(),
  ipAddress: text('ipAddress'),
  userAgent: text('userAgent'),
  userId: text('userId')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
})

export const account = pgTable('account', {
  id: text('id').primaryKey(),
  accountId: text('accountId').notNull(),
  providerId: text('providerId').notNull(),
  userId: text('userId')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  accessToken: text('accessToken'),
  refreshToken: text('refreshToken'),
  idToken: text('idToken'),
  accessTokenExpiresAt: timestamp('accessTokenExpiresAt', { withTimezone: true }),
  refreshTokenExpiresAt: timestamp('refreshTokenExpiresAt', { withTimezone: true }),
  scope: text('scope'),
  password: text('password'),
  createdAt: timestamp('createdAt', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updatedAt', { withTimezone: true }).notNull().defaultNow(),
})

export const verification = pgTable('verification', {
  id: text('id').primaryKey(),
  identifier: text('identifier').notNull(),
  value: text('value').notNull(),
  expiresAt: timestamp('expiresAt').notNull(),
  createdAt: timestamp('createdAt').defaultNow(),
  updatedAt: timestamp('updatedAt').defaultNow(),
})

// --- Platform sync -----------------------------------------------------------

export const linkedAccounts = pgTable('linked_accounts', {
  id: serial('id').primaryKey(),
  userId: text('userId').notNull(),
  platform: text('platform').$type<'xbox' | 'psn' | 'steam'>().notNull(),
  gamertag: text('gamertag').notNull(),
  platformUserId: text('platformUserId'),
  avatarUrl: text('avatarUrl'),
  profile: jsonb('profile').$type<Record<string, unknown>>().notNull().default({}),
  encryptedCredentials: text('encryptedCredentials'),
  status: text('status').notNull().default('linked'),
  lastError: text('lastError'),
  lastSyncedAt: timestamp('lastSyncedAt', { withTimezone: true }),
  createdAt: timestamp('createdAt', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updatedAt', { withTimezone: true }).notNull().defaultNow(),
})

export const statSnapshots = pgTable('stat_snapshots', {
  id: serial('id').primaryKey(),
  userId: text('userId').notNull(),
  linkedAccountId: integer('linkedAccountId').notNull(),
  platform: text('platform').notNull(),
  matchId: text('matchId'),
  metric: text('metric').notNull(),
  value: doublePrecision('value').notNull(),
  raw: jsonb('raw').$type<Record<string, unknown>>().notNull().default({}),
  capturedAt: timestamp('capturedAt', { withTimezone: true }).notNull().defaultNow(),
})

export const playerStats = pgTable('player_stats', {
  userId: text('userId').primaryKey(),
  wins: integer('wins').notNull().default(0),
  losses: integer('losses').notNull().default(0),
  matchesPlayed: integer('matchesPlayed').notNull().default(0),
  sr: integer('sr').notNull().default(1500),
  verifiedMatches: integer('verifiedMatches').notNull().default(0),
  updatedAt: timestamp('updatedAt', { withTimezone: true }).notNull().defaultNow(),
})

// --- Tournaments -------------------------------------------------------------

export type VerificationStatus = 'none' | 'pending' | 'verified' | 'unverified' | 'disputed'

export const matches = pgTable('matches', {
  id: text('id').primaryKey(),
  tournamentId: text('tournamentId').notNull(),
  label: text('label').notNull(),
  round: integer('round').notNull(),
  position: integer('position').notNull(),
  status: text('status').$type<'upcoming' | 'live' | 'complete'>().notNull().default('upcoming'),
  startsAt: text('startsAt'),
  game: text('game'),
  platform: text('platform').$type<'xbox' | 'psn' | 'steam'>(),
  playerAName: text('playerAName'),
  playerASeed: integer('playerASeed'),
  playerAUserId: text('playerAUserId'),
  scoreA: integer('scoreA'),
  playerBName: text('playerBName'),
  playerBSeed: integer('playerBSeed'),
  playerBUserId: text('playerBUserId'),
  scoreB: integer('scoreB'),
  winnerSlot: text('winnerSlot').$type<'A' | 'B'>(),
  nextMatchId: text('nextMatchId'),
  nextSlot: text('nextSlot').$type<'A' | 'B'>(),
  verificationStatus: text('verificationStatus').$type<VerificationStatus>().notNull().default('none'),
  verification: jsonb('verification').$type<Record<string, unknown>>(),
  startedAt: timestamp('startedAt', { withTimezone: true }),
  endedAt: timestamp('endedAt', { withTimezone: true }),
  updatedAt: timestamp('updatedAt', { withTimezone: true }).notNull().defaultNow(),
})

// --- WebRTC signaling --------------------------------------------------------

export const signalingMessages = pgTable('signaling_messages', {
  id: bigserial('id', { mode: 'number' }).primaryKey(),
  matchId: text('matchId').notNull(),
  fromPeer: text('fromPeer').notNull(),
  toPeer: text('toPeer').notNull(),
  type: text('type').notNull(),
  payload: jsonb('payload').notNull(),
  createdAt: timestamp('createdAt', { withTimezone: true }).notNull().defaultNow(),
})

export const streamPeers = pgTable('stream_peers', {
  peerId: text('peerId').primaryKey(),
  matchId: text('matchId').notNull(),
  role: text('role').$type<'competitor' | 'spectator'>().notNull(),
  userId: text('userId'),
  displayName: text('displayName').notNull(),
  streamKind: text('streamKind'),
  muted: boolean('muted').notNull().default(false),
  joinedAt: timestamp('joinedAt', { withTimezone: true }).notNull().defaultNow(),
  lastSeen: timestamp('lastSeen', { withTimezone: true }).notNull().defaultNow(),
})

export type MatchRow = typeof matches.$inferSelect
export type LinkedAccountRow = typeof linkedAccounts.$inferSelect

// --- Notifications, preferences & policy acceptance ---------------------------

export type NotificationType =
  | 'match_alert'
  | 'match_cancelled'
  | 'match_invite'
  | 'auto_match'
  | 'match_status'
  | 'backer'
  | 'membership'
  | 'refund'
  | 'rating'
  | 'payout'
  | 'announcement'
  | 'system'

export const notifications = pgTable('notifications', {
  id: bigserial('id', { mode: 'number' }).primaryKey(),
  userId: text('userId').notNull(),
  type: text('type').$type<NotificationType>().notNull(),
  title: text('title').notNull(),
  message: text('message').notNull(),
  link: text('link'),
  read: boolean('read').notNull().default(false),
  createdAt: timestamp('createdAt', { withTimezone: true }).notNull().defaultNow(),
})

export type NotificationPrefs = {
  inApp: { matchAlerts: boolean; payouts: boolean; announcements: boolean }
  email: { matchAlerts: boolean; payouts: boolean; announcements: boolean }
}

export const userSettings = pgTable('user_settings', {
  userId: text('userId').primaryKey(),
  prefs: jsonb('prefs').$type<Partial<NotificationPrefs>>().notNull().default({}),
  termsAcceptedVersion: text('termsAcceptedVersion'),
  privacyAcceptedVersion: text('privacyAcceptedVersion'),
  fairPlayAcceptedVersion: text('fairPlayAcceptedVersion'),
  acceptedAt: timestamp('acceptedAt', { withTimezone: true }),
  acceptedIp: text('acceptedIp'),
  acceptedUserAgent: text('acceptedUserAgent'),
  updatedAt: timestamp('updatedAt', { withTimezone: true }).notNull().defaultNow(),
})

// --- Double-entry money ledger ----------------------------------------------

export type LedgerAccountCode =
  | 'ESCROW_HOLD'
  | 'PAYPAL_PAYOUT'
  | 'STRIPE_PAYOUT'
  | 'PLATFORM_REVENUE_CUT'

export const ledgerEntries = pgTable('ledger_entries', {
  id: bigserial('id', { mode: 'number' }).primaryKey(),
  transactionId: text('transaction_id').notNull().unique(),
  matchId: text('match_id').references(() => matches.id),
  accountCode: text('account_code').$type<LedgerAccountCode>().notNull(),
  processor: text('processor').$type<'stripe' | 'paypal'>().notNull(),
  debitCents: integer('debit_cents').notNull().default(0),
  creditCents: integer('credit_cents').notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

export const policyAcceptances = pgTable('policy_acceptances', {
  id: bigserial('id', { mode: 'number' }).primaryKey(),
  userId: text('userId').notNull(),
  termsVersion: text('termsVersion').notNull(),
  privacyVersion: text('privacyVersion').notNull(),
  fairPlayVersion: text('fairPlayVersion').notNull(),
  acceptedAt: timestamp('acceptedAt', { withTimezone: true }).notNull().defaultNow(),
  ip: text('ip'),
  userAgent: text('userAgent'),
})
