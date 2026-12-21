'use server'

import { revalidatePath } from 'next/cache'
import { headers } from 'next/headers'
import { createCheckout, setCancelAtPeriodEnd, syncCheckoutSession } from '@/lib/billing'
import { refreshIdentity, startIdentityCheck } from '@/lib/kyc'
import { linkPayoutAccount, unlinkPayoutAccount } from '@/lib/payouts'
import { HttpError, requireUser } from '@/lib/session'

export type BillingState = { error?: string; ok?: boolean }

function fail(error: unknown): { error: string } {
  if (error instanceof HttpError) return { error: error.message }
  console.error('[billing] unexpected failure', error)
  return { error: 'Something went wrong. Please try again.' }
}

const refresh = () => revalidatePath('/billing')

export async function startCheckoutAction(plan: string): Promise<{ clientSecret: string; sessionId: string } | { error: string }> {
  try {
    return await createCheckout(await requireUser(), plan)
  } catch (error) {
    return fail(error)
  }
}

export async function finishCheckoutAction(sessionId: string): Promise<BillingState> {
  try {
    await syncCheckoutSession(await requireUser(), sessionId)
    refresh()
    return { ok: true }
  } catch (error) {
    return fail(error)
  }
}

export async function cancelSubscriptionAction(cancel: boolean): Promise<BillingState> {
  try {
    await setCancelAtPeriodEnd(await requireUser(), cancel === true)
    refresh()
    return { ok: true }
  } catch (error) {
    return fail(error)
  }
}

export async function linkPayoutAction(_prev: BillingState, formData: FormData): Promise<BillingState> {
  try {
    await linkPayoutAccount(await requireUser(), formData.get('paypalEmail'))
    refresh()
    return { ok: true }
  } catch (error) {
    return fail(error)
  }
}

export async function unlinkPayoutAction(): Promise<BillingState> {
  try {
    await unlinkPayoutAccount(await requireUser())
    refresh()
    return { ok: true }
  } catch (error) {
    return fail(error)
  }
}

export async function startIdentityAction(): Promise<{ url: string } | { error: string }> {
  try {
    const user = await requireUser()
    const h = await headers()
    const host = h.get('x-forwarded-host') ?? h.get('host')
    const proto = h.get('x-forwarded-proto') ?? 'https'
    if (!host) throw new HttpError(400, 'Could not determine the site address.')
    const url = await startIdentityCheck(user, `${proto}://${host}/billing?identity=return`)
    refresh()
    return { url }
  } catch (error) {
    return fail(error)
  }
}

export async function refreshIdentityAction(): Promise<BillingState> {
  try {
    await refreshIdentity(await requireUser())
    refresh()
    return { ok: true }
  } catch (error) {
    return fail(error)
  }
}
