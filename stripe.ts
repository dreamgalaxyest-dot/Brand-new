import 'server-only'
import Stripe from 'stripe'
import { HttpError } from '@/lib/session'

let client: Stripe | null = null

export function isStripeConfigured(): boolean {
  return Boolean(process.env.STRIPE_SECRET_KEY)
}

export function stripe(): Stripe {
  const key = process.env.STRIPE_SECRET_KEY
  if (!key) throw new HttpError(503, 'Payments are not configured yet.')
  client ??= new Stripe(key)
  return client
}

const LIVE_SECRET = /^(sk|rk)_live_/

/**
 * Membership checkout only runs against live Stripe. Returns a user-facing reason when a live key or the
 * webhook secret is missing (or a test key is configured), otherwise null.
 */
export function liveCheckoutProblem(): string | null {
  const secret = process.env.STRIPE_SECRET_KEY
  if (!secret) return 'Live payments are not set up yet: STRIPE_SECRET_KEY is missing.'
  if (!LIVE_SECRET.test(secret)) return 'Live payments are not set up yet: STRIPE_SECRET_KEY is a test key. Add your live key (sk_live_...).'
  const publishable = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY
  if (!publishable) return 'Live payments are not set up yet: NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY is missing.'
  if (!publishable.startsWith('pk_live_')) {
    return 'Live payments are not set up yet: NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY is a test key. Add your live key (pk_live_...).'
  }
  if (!process.env.STRIPE_WEBHOOK_SECRET) {
    return 'Live payments are not set up yet: STRIPE_WEBHOOK_SECRET is missing, so memberships could not be activated after payment.'
  }
  return null
}

export function assertLiveCheckout(): void {
  const problem = liveCheckoutProblem()
  if (problem) throw new HttpError(503, problem)
}

/** Test keys only ever see test events and live keys only live ones; anything else is rejected. */
export function eventMatchesKeyMode(livemode: boolean): boolean {
  const key = process.env.STRIPE_SECRET_KEY ?? ''
  return key.startsWith('sk_live_') || key.startsWith('rk_live_') ? livemode : !livemode
}
