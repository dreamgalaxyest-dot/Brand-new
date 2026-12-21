import 'server-only'
import { createHash } from 'node:crypto'
import { firestore, isFirebaseConfigured } from '@/lib/firebase'
import { requireStaffRole } from '@/lib/roles'
import { HttpError, type SessionUser } from '@/lib/session'
import { logAudit } from '@/lib/audit'

const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,255}\.[^\s@]{2,}$/
const ID = /^[A-Za-z0-9]{1,64}$/
export const MAX_PAYOUT_CENTS = 500_000

export type PayoutAccount = { paypalEmail: string; linkedAt: string }
export type PayoutStatus = 'pending' | 'approved' | 'processing' | 'sent' | 'failed'
export type PayoutEntry = {
  id: string
  userId: string
  userTag: string
  amountCents: number
  note: string
  status: PayoutStatus
  error: string | null
  paypalBatchId: string | null
  createdAt: string
}

const STATUSES: readonly PayoutStatus[] = ['pending', 'approved', 'processing', 'sent', 'failed']

export function isPayPalConfigured(): boolean {
  return Boolean(process.env.PAYPAL_CLIENT_ID && process.env.PAYPAL_CLIENT_SECRET)
}

function requireDb() {
  if (!isFirebaseConfigured()) throw new HttpError(503, 'Firestore is not configured yet.')
  return firestore()
}

/**
 * Bank accounts are linked inside PayPal; Dream Galaxy only stores the PayPal email that receives the
 * weekly payout, never any bank numbers.
 */
export async function getPayoutAccount(userId: string): Promise<PayoutAccount | null> {
  if (!isFirebaseConfigured()) return null
  const d = (await firestore().collection('payoutAccounts').doc(userId).get()).data()
  if (!d || typeof d.paypalEmail !== 'string') return null
  return { paypalEmail: d.paypalEmail, linkedAt: d.linkedAt?.toDate?.().toISOString() ?? '' }
}

export async function linkPayoutAccount(user: SessionUser, rawEmail: unknown): Promise<void> {
  const email = typeof rawEmail === 'string' ? rawEmail.trim().toLowerCase() : ''
  if (!EMAIL.test(email) || email.length > 254) throw new HttpError(400, 'Enter the email address of your PayPal account.')
  await requireDb().collection('payoutAccounts').doc(user.id).set({ userId: user.id, paypalEmail: email, linkedAt: new Date() })
}

export async function unlinkPayoutAccount(user: SessionUser): Promise<void> {
  await requireDb().collection('payoutAccounts').doc(user.id).delete()
}

function entryFrom(id: string, d: FirebaseFirestore.DocumentData): PayoutEntry {
  return {
    id,
    userId: String(d.userId ?? ''),
    userTag: String(d.userTag ?? ''),
    amountCents: Number(d.amountCents ?? 0),
    note: String(d.note ?? ''),
    status: STATUSES.find((s) => s === d.status) ?? 'pending',
    error: typeof d.error === 'string' ? d.error : null,
    paypalBatchId: typeof d.paypalBatchId === 'string' ? d.paypalBatchId : null,
    createdAt: d.createdAt?.toDate?.().toISOString() ?? '',
  }
}

export async function listPayouts(limit = 50): Promise<PayoutEntry[]> {
  if (!isFirebaseConfigured()) return []
  const snap = await firestore().collection('payouts').orderBy('createdAt', 'desc').limit(limit).get()
  return snap.docs.map((doc) => entryFrom(doc.id, doc.data()))
}

export async function createPayoutEntry(actor: SessionUser, raw: { tag: unknown; amount: unknown; note: unknown }): Promise<void> {
  await requireStaffRole(actor, 'super')
  const db = requireDb()
  const tag = typeof raw.tag === 'string' ? raw.tag.trim() : ''
  const note = typeof raw.note === 'string' ? raw.note.trim().slice(0, 140) : ''
  const cents = Math.round(Number(raw.amount) * 100)
  if (!/^[A-Za-z0-9_]{3,20}$/.test(tag)) throw new HttpError(400, 'Enter a valid username.')
  if (!Number.isFinite(cents) || cents < 100 || cents > MAX_PAYOUT_CENTS) {
    throw new HttpError(400, `Amount must be between $1.00 and $${MAX_PAYOUT_CENTS / 100}.`)
  }
  const owner = (await db.collection('usernames').doc(tag.toLowerCase()).get()).data()?.userId
  if (typeof owner !== 'string') throw new HttpError(404, 'No player has that username.')
  const ref = await db.collection('payouts').add({
    userId: owner,
    userTag: tag,
    amountCents: cents,
    note,
    status: 'pending',
    createdBy: actor.id,
    createdAt: new Date(),
  })
  await logAudit(actor, 'payout.create', { id: ref.id, tag, cents })
}

/** Moves a payout between review states. Only `pending -> approved|failed` and recovery of stuck payouts are allowed. */
export async function reviewPayout(actor: SessionUser, id: string, to: 'approved' | 'failed' | 'sent'): Promise<void> {
  await requireStaffRole(actor, 'super')
  if (!ID.test(id)) throw new HttpError(400, 'Invalid payout.')
  const ref = requireDb().collection('payouts').doc(id)
  await firestore().runTransaction(async (tx) => {
    const snap = await tx.get(ref)
    if (!snap.exists) throw new HttpError(404, 'Payout not found.')
    const from = snap.data()?.status
    const allowed =
      (from === 'pending' && (to === 'approved' || to === 'failed')) ||
      (from === 'approved' && to === 'failed') ||
      (from === 'processing' && (to === 'approved' || to === 'sent'))
    if (!allowed) throw new HttpError(400, `A ${from} payout cannot be marked ${to}.`)
    tx.update(ref, { status: to, reviewedBy: actor.id, updatedAt: new Date() })
  })
  await logAudit(actor, `payout.${to}`, { id })
}

async function paypalToken(base: string): Promise<string> {
  const basic = Buffer.from(`${process.env.PAYPAL_CLIENT_ID}:${process.env.PAYPAL_CLIENT_SECRET}`).toString('base64')
  const res = await fetch(`${base}/v1/oauth2/token`, {
    method: 'POST',
    headers: { Authorization: `Basic ${basic}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'grant_type=client_credentials',
  })
  if (!res.ok) throw new Error(`PayPal auth failed (${res.status})`)
  return String((await res.json()).access_token)
}

export type PayoutRun = { skipped?: string; submitted: number; held: number; batchId?: string }

/**
 * Sends approved payouts through PayPal Payouts. Entries are claimed atomically before the API call, the
 * batch id is derived from the claimed ids so a retry cannot pay the same set twice, and players without a
 * linked PayPal account or verified identity stay approved until they finish setup.
 */
export async function runPayouts(): Promise<PayoutRun> {
  if (!isPayPalConfigured()) return { skipped: 'PayPal credentials are not configured.', submitted: 0, held: 0 }
  const db = requireDb()
  const approved = await db.collection('payouts').where('status', '==', 'approved').limit(200).get()

  const ready: { id: string; email: string; cents: number; note: string }[] = []
  let held = 0
  for (const doc of approved.docs) {
    const d = doc.data()
    const [account, profile] = await Promise.all([
      getPayoutAccount(String(d.userId)),
      db.collection('users').doc(String(d.userId)).get(),
    ])
    if (!account || profile.data()?.kycStatus !== 'verified') {
      held++
      continue
    }
    const claimed = await db.runTransaction(async (tx) => {
      const fresh = await tx.get(doc.ref)
      if (fresh.data()?.status !== 'approved') return false
      tx.update(doc.ref, { status: 'processing', updatedAt: new Date() })
      return true
    })
    if (claimed) ready.push({ id: doc.id, email: account.paypalEmail, cents: Number(d.amountCents), note: String(d.note ?? '') })
  }
  if (!ready.length) return { submitted: 0, held }

  const base = process.env.PAYPAL_ENV === 'sandbox' ? 'https://api-m.sandbox.paypal.com' : 'https://api-m.paypal.com'
  const batchId = `dg-${createHash('sha256')
    .update(ready.map((r) => r.id).sort().join(','))
    .digest('hex')
    .slice(0, 24)}`
  const revert = (error: string) =>
    Promise.all(ready.map((r) => db.collection('payouts').doc(r.id).update({ status: 'approved', error, updatedAt: new Date() })))

  try {
    const token = await paypalToken(base)
    const res = await fetch(`${base}/v1/payments/payouts`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sender_batch_header: { sender_batch_id: batchId, email_subject: 'Your Dream Galaxy EST payout' },
        items: ready.map((r) => ({
          recipient_type: 'EMAIL',
          receiver: r.email,
          amount: { value: (r.cents / 100).toFixed(2), currency: 'USD' },
          note: r.note || 'Dream Galaxy EST weekly payout',
          sender_item_id: r.id,
        })),
      }),
    })
    if (!res.ok) {
      await revert(`PayPal rejected the batch (${res.status})`)
      return { submitted: 0, held: held + ready.length, batchId }
    }
    const paypalBatchId = String((await res.json()).batch_header?.payout_batch_id ?? batchId)
    await Promise.all(
      ready.map((r) =>
        db.collection('payouts').doc(r.id).update({ status: 'sent', paypalBatchId, error: null, updatedAt: new Date() }),
      ),
    )
    return { submitted: ready.length, held, batchId: paypalBatchId }
  } catch (error) {
    // The request may or may not have reached PayPal, so entries stay "processing" for manual reconciliation.
    console.error('[payouts] batch outcome unknown', error)
    await Promise.all(
      ready.map((r) =>
        db.collection('payouts').doc(r.id).update({ error: 'Outcome unknown. Check PayPal before re-queueing.', updatedAt: new Date() }),
      ),
    )
    throw new HttpError(502, 'PayPal could not be reached. Payouts are held for review.')
  }
}
