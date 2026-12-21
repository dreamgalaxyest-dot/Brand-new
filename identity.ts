import 'server-only'
import { createHmac } from 'node:crypto'
import { pool } from '@/lib/db'
import { HttpError } from '@/lib/session'

const MAX_ATTEMPTS = 5
const WINDOW_HOURS = 24

/** Server-side pepper: without it a leaked table of hashes could be brute-forced across the 9-digit SSN space. */
function pepper(): string {
  const key = process.env.CREDENTIALS_ENCRYPTION_KEY || process.env.BETTER_AUTH_SECRET
  if (!key) throw new HttpError(503, 'Identity verification is not configured on the server.')
  return key
}

export function parseSsn(raw: unknown): string {
  const digits = typeof raw === 'string' ? raw.replace(/\D/g, '') : ''
  const area = Number(digits.slice(0, 3))
  const valid = digits.length === 9 && area !== 0 && area !== 666 && area < 900 && digits.slice(3, 5) !== '00' && digits.slice(5) !== '0000'
  if (!valid) throw new HttpError(400, 'Enter a valid 9-digit Social Security Number.')
  return digits
}

function hashSsn(digits: string): string {
  return createHmac('sha256', pepper()).update(`ssn:${digits}`).digest('hex')
}

export type IdentityStatus = { verified: boolean; last4: string | null; verifiedAt: string | null }

export async function getIdentityStatus(userId: string): Promise<IdentityStatus> {
  try {
    const { rows } = await pool.query('SELECT last4, "verifiedAt" FROM identity_verifications WHERE "userId" = $1', [userId])
    if (!rows[0]) return { verified: false, last4: null, verifiedAt: null }
    return { verified: true, last4: String(rows[0].last4), verifiedAt: new Date(rows[0].verifiedAt).toISOString() }
  } catch (error) {
    console.error('[identity] status failed', error)
    return { verified: false, last4: null, verifiedAt: null }
  }
}

/** Throws unless the player has verified an identity. Used before entering matchmaking or hosting a lobby. */
export async function assertIdentityVerified(userId: string): Promise<void> {
  if (!(await getIdentityStatus(userId)).verified) {
    throw new HttpError(403, 'Verify your identity in Settings before playing.')
  }
}

async function takeAttempt(userId: string): Promise<void> {
  const { rows } = await pool.query(
    `INSERT INTO identity_attempts ("userId", attempts, "windowStart") VALUES ($1, 1, now())
     ON CONFLICT ("userId") DO UPDATE SET
       attempts = CASE WHEN identity_attempts."windowStart" < now() - make_interval(hours => $2) THEN 1 ELSE identity_attempts.attempts + 1 END,
       "windowStart" = CASE WHEN identity_attempts."windowStart" < now() - make_interval(hours => $2) THEN now() ELSE identity_attempts."windowStart" END
     RETURNING attempts`,
    [userId, WINDOW_HOURS],
  )
  if (Number(rows[0].attempts) > MAX_ATTEMPTS) {
    throw new HttpError(429, 'Too many verification attempts. Try again tomorrow or contact support.')
  }
}

/**
 * Links one SSN to one account. Only an HMAC and the last four digits are stored; the number itself is never
 * persisted or logged. A repeat SSN is rejected without revealing which account holds it.
 */
export async function verifyIdentity(userId: string, rawSsn: unknown): Promise<IdentityStatus> {
  const digits = parseSsn(rawSsn)
  await takeAttempt(userId)
  if ((await getIdentityStatus(userId)).verified) {
    throw new HttpError(409, 'Your identity is already verified. Contact support to change it.')
  }
  try {
    await pool.query('INSERT INTO identity_verifications ("userId", "ssnHash", last4) VALUES ($1, $2, $3)', [
      userId,
      hashSsn(digits),
      digits.slice(5),
    ])
  } catch (error) {
    if ((error as { code?: string }).code === '23505') {
      throw new HttpError(409, 'This identity cannot be used. If you already have an account, sign in to it or contact support.')
    }
    throw error
  }
  return getIdentityStatus(userId)
}
