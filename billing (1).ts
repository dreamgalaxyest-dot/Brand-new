import 'server-only'
import type Stripe from 'stripe'
import { firestore, isFirebaseConfigured } from '@/lib/firebase'
import { createNotifications } from '@/lib/notifications'
import { assertLiveCheckout, stripe } from '@/lib/stripe'
import { HttpError, type SessionUser } from '@/lib/session'

export const TRIAL_DAYS = 30
const DAY_MS = 86_400_000

export const PLANS = {
  monthly: { id: 'monthly', label: 'Monthly', amountCents: 3000, interval: 'month' },
  yearly: { id: 'yearly', label: 'Yearly', amountCents: 10000, interval: 'year' },
} as const
export type PlanId = keyof typeof PLANS

export const isPlanId = (value: unknown): value is PlanId => value === 'monthly' || value === 'yearly'

export type SubscriptionStatus = 'none' | 'trialing' | 'active' | 'past_due' | 'canceled' | 'rejected'

/** Firestore document `subscriptions/{userId}`. Written only by server code from Stripe's own objects. */
export type Billing = {
  status: SubscriptionStatus
  plan: PlanId | null
  /** End of the platform's free first month, counted from account creation. */
  freeMonthEndsAt: string | null
  currentPeriodEnd: string | null
  trialEnd: string | null
  cancelAtPeriodEnd: boolean
  cardBrand: string | null
  cardFunding: string | null
  cardLast4: string | null
  rejectionReason: string | null
}

const EMPTY: Billing = {
  status: 'none',
  plan: null,
  freeMonthEndsAt: null,
  currentPeriodEnd: null,
  trialEnd: null,
  cancelAtPeriodEnd: false,
  cardBrand: null,
  cardFunding: null,
  cardLast4: null,
  rejectionReason: null,
}

const iso = (value: unknown): string | null => {
  const date = (value as { toDate?: () => Date } | null)?.toDate?.()
  return date ? date.toISOString() : null
}

async function freeMonthEnd(userId: string): Promise<string | null> {
  const snap = await firestore().collection('users').doc(userId).get()
  const created = (snap.data()?.createdAt as { toDate?: () => Date } | undefined)?.toDate?.()
  return created ? new Date(created.getTime() + TRIAL_DAYS * DAY_MS).toISOString() : null
}

export async function getBilling(user: SessionUser): Promise<Billing> {
  if (!isFirebaseConfigured()) return EMPTY
  const [subSnap, freeMonthEndsAt] = await Promise.all([
    firestore().collection('subscriptions').doc(user.id).get(),
    freeMonthEnd(user.id),
  ])
  const d = subSnap.data()
  if (!d) return { ...EMPTY, freeMonthEndsAt }
  return {
    status: (['trialing', 'active', 'past_due', 'canceled', 'rejected'] as const).find((s) => s === d.status) ?? 'none',
    plan: isPlanId(d.plan) ? d.plan : null,
    freeMonthEndsAt,
    currentPeriodEnd: iso(d.currentPeriodEnd),
    trialEnd: iso(d.trialEnd),
    cancelAtPeriodEnd: d.cancelAtPeriodEnd === true,
    cardBrand: typeof d.cardBrand === 'string' ? d.cardBrand : null,
    cardFunding: typeof d.cardFunding === 'string' ? d.cardFunding : null,
    cardLast4: typeof d.cardLast4 === 'string' ? d.cardLast4 : null,
    rejectionReason: typeof d.rejectionReason === 'string' ? d.rejectionReason : null,
  }
}

/** Visa debit or prepaid only. Anything else (credit, unknown funding, other networks) is refused. */
export function isCardAllowed(card: { brand?: string | null; funding?: string | null } | null | undefined): boolean {
  if (!card) return false
  return card.brand === 'visa' && (card.funding === 'debit' || card.funding === 'prepaid')
}

function rejectionReason(card: Stripe.PaymentMethod.Card): string {
  if (card.funding === 'credit') return 'Credit cards are not accepted. Use a Visa debit or prepaid card.'
  if (card.brand !== 'visa') return 'Only Visa debit or prepaid cards are accepted.'
  return 'This card type could not be verified as debit or prepaid.'
}

function toStatus(status: Stripe.Subscription.Status): SubscriptionStatus {
  if (status === 'trialing') return 'trialing'
  if (status === 'active') return 'active'
  if (status === 'past_due' || status === 'unpaid') return 'past_due'
  if (status === 'canceled' || status === 'incomplete_expired') return 'canceled'
  return 'none'
}

async function paymentMethodFor(sub: Stripe.Subscription): Promise<Stripe.PaymentMethod | null> {
  const direct = sub.default_payment_method
  if (direct && typeof direct !== 'string') return direct
  if (typeof direct === 'string') return stripe().paymentMethods.retrieve(direct)
  const customerId = typeof sub.customer === 'string' ? sub.customer : sub.customer.id
  const customer = await stripe().customers.retrieve(customerId, { expand: ['invoice_settings.default_payment_method'] })
  if (!customer.deleted) {
    const fallback = customer.invoice_settings?.default_payment_method
    if (fallback && typeof fallback !== 'string') return fallback
  }
  const list = await stripe().paymentMethods.list({ customer: customerId, type: 'card', limit: 1 })
  return list.data[0] ?? null
}

/**
 * Mirrors a Stripe subscription into Firestore. The state is derived entirely from the object Stripe
 * returns, so replayed or out-of-order webhooks and the post-checkout sync converge on the same result.
 * A subscription paid with a credit card (or any non Visa-debit/prepaid card) is cancelled before it
 * can be charged.
 */
export async function syncSubscription(subscriptionId: string): Promise<void> {
  if (!/^sub_[A-Za-z0-9]+$/.test(subscriptionId)) throw new HttpError(400, 'Invalid subscription.')
  const sub = await stripe().subscriptions.retrieve(subscriptionId, { expand: ['default_payment_method'] })
  const userId = sub.metadata?.userId
  if (!userId) return

  const ref = firestore().collection('subscriptions').doc(userId)
  const existing = (await ref.get()).data()
  const status = toStatus(sub.status)
  if (existing?.stripeSubscriptionId && existing.stripeSubscriptionId !== sub.id && status === 'canceled') return

  const live = status === 'trialing' || status === 'active' || status === 'past_due'
  const pm = live ? await paymentMethodFor(sub) : null
  const card = pm?.card ?? null

  let next: Record<string, unknown>
  if (live && pm && !isCardAllowed(card)) {
    const reason = card ? rejectionReason(card as Stripe.PaymentMethod.Card) : 'Only Visa debit or prepaid cards are accepted.'
    await stripe().subscriptions.cancel(sub.id)
    await stripe().paymentMethods.detach(pm.id).catch(() => undefined)
    next = { status: 'rejected', rejectionReason: reason, cancelAtPeriodEnd: false }
  } else if (status === 'canceled' && existing?.status === 'rejected' && existing.stripeSubscriptionId === sub.id) {
    return
  } else {
    const periodEnd = sub.items.data[0]?.current_period_end
    next = {
      status,
      rejectionReason: null,
      cancelAtPeriodEnd: sub.cancel_at_period_end,
      currentPeriodEnd: periodEnd ? new Date(periodEnd * 1000) : null,
      trialEnd: sub.trial_end ? new Date(sub.trial_end * 1000) : null,
    }
  }

  await ref.set(
    {
      ...next,
      userId,
      plan: isPlanId(sub.metadata?.plan) ? sub.metadata.plan : (existing?.plan ?? null),
      stripeSubscriptionId: sub.id,
      stripeCustomerId: typeof sub.customer === 'string' ? sub.customer : sub.customer.id,
      cardBrand: card?.brand ?? null,
      cardFunding: card?.funding ?? null,
      cardLast4: card?.last4 ?? null,
      updatedAt: new Date(),
    },
    { merge: true },
  )

  if (existing?.status !== next.status) await notifyMembership(userId, String(next.status), String(next.rejectionReason ?? ''))
}

const MEMBERSHIP_NOTICE: Partial<Record<string, { title: string; message: string }>> = {
  trialing: { title: 'Membership started', message: 'Your membership is active. Your first charge happens when your free month ends.' },
  active: { title: 'Membership active', message: 'Your payment went through and your membership is active.' },
  past_due: { title: 'Membership payment failed', message: 'We could not charge your card. Update your payment method to keep your membership.' },
  canceled: { title: 'Membership ended', message: 'Your membership has ended. You can subscribe again any time.' },
}

async function notifyMembership(userId: string, status: string, rejection: string) {
  const notice =
    status === 'rejected'
      ? { title: 'Membership card declined', message: rejection || 'Only Visa debit or prepaid cards are accepted.' }
      : MEMBERSHIP_NOTICE[status]
  if (!notice) return
  await createNotifications([{ userId, type: 'membership', ...notice, link: '/billing' }])
}

async function customerFor(user: SessionUser, existing: string | undefined): Promise<string> {
  if (existing) return existing
  const customer = await stripe().customers.create({
    email: user.email,
    name: user.name,
    metadata: { userId: user.id },
  })
  await firestore().collection('subscriptions').doc(user.id).set({ stripeCustomerId: customer.id, userId: user.id }, { merge: true })
  return customer.id
}

/** Starts an embedded Checkout session. The free month is honoured by deferring the first charge. */
export async function createCheckout(user: SessionUser, planId: unknown): Promise<{ clientSecret: string; sessionId: string }> {
  if (!isFirebaseConfigured()) throw new HttpError(503, 'Firestore is not configured yet.')
  assertLiveCheckout()
  if (!isPlanId(planId)) throw new HttpError(400, 'Choose the monthly or yearly plan.')
  const plan = PLANS[planId]

  const snap = await firestore().collection('subscriptions').doc(user.id).get()
  const current = snap.data()
  if (current?.status === 'trialing' || current?.status === 'active' || current?.status === 'past_due') {
    throw new HttpError(409, 'You already have a subscription. Cancel it before choosing another plan.')
  }

  const freeEnd = await freeMonthEnd(user.id)
  const remainingDays = freeEnd ? Math.floor((new Date(freeEnd).getTime() - Date.now()) / DAY_MS) : 0
  const customer = await customerFor(user, typeof current?.stripeCustomerId === 'string' ? current.stripeCustomerId : undefined)

  const session = await stripe().checkout.sessions.create({
    ui_mode: 'embedded_page',
    redirect_on_completion: 'never',
    mode: 'subscription',
    customer,
    client_reference_id: user.id,
    allowed_payment_method_types: ['card'],
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: 'usd',
          unit_amount: plan.amountCents,
          recurring: { interval: plan.interval },
          product_data: { name: `Dream Galaxy EST ${plan.label}` },
        },
      },
    ],
    subscription_data: {
      metadata: { userId: user.id, plan: plan.id },
      // Stripe needs at least two days of trial; a shorter remainder is billed straight away.
      ...(remainingDays >= 2 ? { trial_period_days: remainingDays } : {}),
    },
  })
  if (!session.client_secret) throw new HttpError(502, 'Could not start checkout.')
  return { clientSecret: session.client_secret, sessionId: session.id }
}

/** Reconciles a finished Checkout session for the signed-in user (used when the webhook is slow or absent). */
export async function syncCheckoutSession(user: SessionUser, sessionId: unknown): Promise<void> {
  if (typeof sessionId !== 'string' || !/^cs_[A-Za-z0-9_]+$/.test(sessionId)) throw new HttpError(400, 'Invalid checkout session.')
  const session = await stripe().checkout.sessions.retrieve(sessionId)
  if (session.client_reference_id !== user.id) throw new HttpError(403, 'That checkout does not belong to you.')
  const subId = typeof session.subscription === 'string' ? session.subscription : session.subscription?.id
  if (subId) await syncSubscription(subId)
}

export async function setCancelAtPeriodEnd(user: SessionUser, cancel: boolean): Promise<void> {
  const data = (await firestore().collection('subscriptions').doc(user.id).get()).data()
  const subId = data?.stripeSubscriptionId
  if (typeof subId !== 'string') throw new HttpError(404, 'No subscription found.')
  await stripe().subscriptions.update(subId, { cancel_at_period_end: cancel })
  await syncSubscription(subId)
}
