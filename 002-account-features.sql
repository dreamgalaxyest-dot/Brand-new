CREATE TABLE IF NOT EXISTS notifications (
  id          bigserial PRIMARY KEY,
  "userId"    text NOT NULL,
  type        text NOT NULL,
  title       text NOT NULL,
  message     text NOT NULL,
  link        text,
  read        boolean NOT NULL DEFAULT false,
  "createdAt" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS notifications_user_created_idx ON notifications ("userId", "createdAt" DESC);
CREATE INDEX IF NOT EXISTS notifications_user_unread_idx ON notifications ("userId") WHERE read = false;

CREATE TABLE IF NOT EXISTS user_settings (
  "userId"                 text PRIMARY KEY,
  prefs                    jsonb NOT NULL DEFAULT '{}'::jsonb,
  "termsAcceptedVersion"   text,
  "privacyAcceptedVersion" text,
  "fairPlayAcceptedVersion" text,
  "acceptedAt"             timestamptz,
  "acceptedIp"             text,
  "acceptedUserAgent"      text,
  "updatedAt"              timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS policy_acceptances (
  id            bigserial PRIMARY KEY,
  "userId"      text NOT NULL,
  "termsVersion"    text NOT NULL,
  "privacyVersion"  text NOT NULL,
  "fairPlayVersion" text NOT NULL,
  "acceptedAt"  timestamptz NOT NULL DEFAULT now(),
  ip            text,
  "userAgent"   text
);
CREATE INDEX IF NOT EXISTS policy_acceptances_user_idx ON policy_acceptances ("userId");
