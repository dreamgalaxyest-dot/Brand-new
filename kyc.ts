import 'server-only'
import type Stripe from 'stripe'
import { firestore, isFirebaseConfigured } from '@/lib/firebase'
import { stripe } from '@/lib/stripe'
import { HttpError, type SessionUser } from '@/lib/session'

type KycStatus = 'none' | 'pending' | 'verified'

function statusFor(session: Stripe.Identity.VerificationSession): KycStatus {
  if (session.status === 'verified') return 'verified'
  if (session.status === 'processing') return 'pending'
  return 'none'
}

export async function getKycStatus(userId: string): Promise<KycStatus> {
  if (!isFirebaseConfigured()) return 'none'
  const status = (await firestore().collection('users').doc(userId).get()).data()?.kycStatus
  return status === 'verified' || status === 'pending' ? status : 'none'
}

/**
 * Starts Stripe Identity (government ID number / SSN check). Stripe collects and verifies the number on
 * its hosted page; only the session id and resulting status are stored here, never the number itself.
 */
export async function startIdentityCheck(user: SessionUser, returnUrl: string): Promise<string> {
  if (!isFirebaseConfigured()) throw new HttpError(503, 'Firestore is not configured yet.')
  const ref = firestore().collection('users').doc(user.id)
  if ((await ref.get()).data()?.kycStatus === 'verified') throw new HttpError(409, 'Your identity is already verified.')
  try {
    const session = await stripe().identity.verificationSessions.create({
      type: 'id_number',
      metadata: { userId: user.id },
      provided_details: { email: user.email },
      return_url: returnUrl,
    })
    await ref.set({ kycStatus: 'pending', kycSessionId: session.id, updatedAt: new Date() }, { merge: true })
    if (!session.url) throw new HttpError(502, 'Stripe did not return a verification link.')
    return session.url
  } catch (error) {
    if (error instanceof HttpError) throw error
    console.error('[kyc] could not start identity check', error)
    throw new HttpError(502, 'Identity verification is not available on this Stripe account yet.')
  }
}

/** Applies a Stripe Identity session's outcome to the owning user's profile. */
export async function applyIdentitySession(session: Stripe.Identity.VerificationSession): Promise<void> {
  const userId = session.metadata?.userId
  if (!userId) return
  const ref = firestore().collection('users').doc(userId)
  const stored = (await ref.get()).data()?.kycSessionId
  if (stored !== session.id) return
  await ref.set({ kycStatus: statusFor(session), updatedAt: new Date() }, { merge: true })
}

export async function refreshIdentity(user: SessionUser): Promise<void> {
  const sessionId = (await firestore().collection('users').doc(user.id).get()).data()?.kycSessionId
  if (typeof sessionId !== 'string') return
  const session = await stripe().identity.verificationSessions.retrieve(sessionId)
  await applyIdentitySession(session)
}
