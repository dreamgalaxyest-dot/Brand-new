CREATE TABLE IF NOT EXISTS "user" (
  id               text PRIMARY KEY,
  name             text NOT NULL,
  email            text NOT NULL UNIQUE,
  "emailVerified"  boolean NOT NULL DEFAULT false,
  image            text,
  "createdAt"      timestamp NOT NULL DEFAULT now(),
  "updatedAt"      timestamp NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS session (
  id          text PRIMARY KEY,
  "expiresAt" timestamptz NOT NULL,
  token       text NOT NULL UNIQUE,
  "createdAt" timestamptz NOT NULL DEFAULT now(),
  "updatedAt" timestamptz NOT NULL DEFAULT now(),
  "ipAddress" text,
  "userAgent" text,
  "userId"    text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS account (
  id                      text PRIMARY KEY,
  "accountId"             text NOT NULL,
  "providerId"            text NOT NULL,
  "userId"                text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  "accessToken"           text,
  "refreshToken"          text,
  "idToken"               text,
  "accessTokenExpiresAt"  timestamptz,
  "refreshTokenExpiresAt" timestamptz,
  scope                   text,
  password                text,
  "createdAt"             timestamptz NOT NULL DEFAULT now(),
  "updatedAt"             timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS verification (
  id          text PRIMARY KEY,
  identifier  text NOT NULL,
  value       text NOT NULL,
  "expiresAt" timestamp NOT NULL,
  "createdAt" timestamp DEFAULT now(),
  "updatedAt" timestamp DEFAULT now()
);

CREATE TABLE IF NOT EXISTS linked_accounts (
  id                    serial PRIMARY KEY,
  "userId"              text NOT NULL,
  platform              text NOT NULL,
  gamertag              text NOT NULL,
  "platformUserId"      text,
  "avatarUrl"           text,
  profile               jsonb NOT NULL DEFAULT '{}'::jsonb,
  "encryptedCredentials" text,
  status                text NOT NULL DEFAULT 'linked',
  "lastError"           text,
  "lastSyncedAt"        timestamptz,
  "createdAt"           timestamptz NOT NULL DEFAULT now(),
  "updatedAt"           timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS stat_snapshots (
  id                 serial PRIMARY KEY,
  "userId"           text NOT NULL,
  "linkedAccountId"  integer NOT NULL,
  platform           text NOT NULL,
  "matchId"          text,
  metric             text NOT NULL,
  value              double precision NOT NULL,
  raw                jsonb NOT NULL DEFAULT '{}'::jsonb,
  "capturedAt"       timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS player_stats (
  "userId"           text PRIMARY KEY,
  wins               integer NOT NULL DEFAULT 0,
  losses             integer NOT NULL DEFAULT 0,
  "matchesPlayed"    integer NOT NULL DEFAULT 0,
  sr                 integer NOT NULL DEFAULT 1500,
  "verifiedMatches"  integer NOT NULL DEFAULT 0,
  "updatedAt"        timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS matches (
  id                   text PRIMARY KEY,
  "tournamentId"       text NOT NULL,
  label                text NOT NULL,
  round                integer NOT NULL,
  position             integer NOT NULL,
  status               text NOT NULL DEFAULT 'upcoming',
  "startsAt"           text,
  game                 text,
  platform             text,
  "playerAName"        text,
  "playerASeed"        integer,
  "playerAUserId"      text,
  "scoreA"             integer,
  "playerBName"        text,
  "playerBSeed"        integer,
  "playerBUserId"      text,
  "scoreB"             integer,
  "winnerSlot"         text,
  "nextMatchId"        text,
  "nextSlot"           text,
  "verificationStatus" text NOT NULL DEFAULT 'none',
  verification         jsonb,
  "startedAt"          timestamptz,
  "endedAt"            timestamptz,
  "updatedAt"          timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS signaling_messages (
  id          bigserial PRIMARY KEY,
  "matchId"   text NOT NULL,
  "fromPeer"  text NOT NULL,
  "toPeer"    text NOT NULL,
  type        text NOT NULL,
  payload     jsonb NOT NULL,
  "createdAt" timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS stream_peers (
  "peerId"      text PRIMARY KEY,
  "matchId"     text NOT NULL,
  role          text NOT NULL,
  "userId"      text,
  "displayName" text NOT NULL,
  "streamKind"  text,
  muted         boolean NOT NULL DEFAULT false,
  "joinedAt"    timestamptz NOT NULL DEFAULT now(),
  "lastSeen"    timestamptz NOT NULL DEFAULT now()
);
