-- Better Auth two-factor plugin
ALTER TABLE "user" ADD COLUMN IF NOT EXISTS "twoFactorEnabled" boolean DEFAULT false;

CREATE TABLE IF NOT EXISTS "twoFactor" (
  id                        text PRIMARY KEY,
  secret                    text NOT NULL,
  "backupCodes"             text NOT NULL,
  "userId"                  text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  verified                  boolean DEFAULT true,
  "failedVerificationCount" integer DEFAULT 0,
  "lockedUntil"             timestamptz
);
CREATE INDEX IF NOT EXISTS twofactor_user_idx ON "twoFactor" ("userId");
CREATE INDEX IF NOT EXISTS twofactor_secret_idx ON "twoFactor" (secret);

-- Anti-duplicate identity verification. Only a peppered HMAC of the SSN and its last four digits are stored.
CREATE TABLE IF NOT EXISTS identity_verifications (
  "userId"     text PRIMARY KEY,
  "ssnHash"    text NOT NULL UNIQUE,
  last4        text NOT NULL,
  "verifiedAt" timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS identity_attempts (
  "userId"      text PRIMARY KEY,
  attempts      integer NOT NULL DEFAULT 0,
  "windowStart" timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS session_user_created_idx ON session ("userId", "createdAt" DESC);
