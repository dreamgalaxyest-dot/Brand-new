'use server'

import { revalidatePath } from 'next/cache'
import {
  confirmRepayment,
  createOffer,
  repayLoan,
  respondToOffer,
  validateOfferInput,
  withdrawOffer,
} from '@/lib/extra-backing'
import { joinMatch, leaveMatch } from '@/lib/scheduled-matches'
import { HttpError, requireUser } from '@/lib/session'

export type ActionState = { error?: string; ok?: boolean; id?: string; status?: string }

function fail(error: unknown): ActionState {
  if (error instanceof HttpError) return { error: error.message }
  console.error('[actions] unexpected failure', error)
  return { error: 'Something went wrong. Please try again.' }
}

function refreshMatch(matchId?: string) {
  if (matchId && /^[A-Za-z0-9]{1,64}$/.test(matchId)) revalidatePath(`/crowdfund/${matchId}`)
  revalidatePath('/crowdfund')
  revalidatePath('/profile')
  revalidatePath('/', 'layout')
}

export async function joinMatchAction(matchId: string): Promise<ActionState> {
  try {
    const user = await requireUser()
    await joinMatch(user, String(matchId))
    refreshMatch(matchId)
    return { ok: true }
  } catch (error) {
    return fail(error)
  }
}

export async function leaveMatchAction(matchId: string): Promise<ActionState> {
  try {
    const user = await requireUser()
    await leaveMatch(user, String(matchId))
    refreshMatch(matchId)
    return { ok: true }
  } catch (error) {
    return fail(error)
  }
}

export async function createExtraOfferAction(
  matchId: string,
  terms: { shareCents: number; interestPct: number; paybackDays: number },
): Promise<ActionState> {
  try {
    const user = await requireUser()
    const input = validateOfferInput({
      shareCents: terms?.shareCents,
      interestPct: terms?.interestPct,
      paybackDays: terms?.paybackDays,
    })
    const id = await createOffer(user, String(matchId), input)
    refreshMatch(matchId)
    return { ok: true, id }
  } catch (error) {
    return fail(error)
  }
}

export async function respondToOfferAction(offerId: string, matchId: string, accept: boolean): Promise<ActionState> {
  try {
    const user = await requireUser()
    await respondToOffer(user, String(offerId), accept === true)
    refreshMatch(matchId)
    return { ok: true }
  } catch (error) {
    return fail(error)
  }
}

export async function withdrawOfferAction(offerId: string, matchId: string): Promise<ActionState> {
  try {
    const user = await requireUser()
    await withdrawOffer(user, String(offerId))
    refreshMatch(matchId)
    return { ok: true }
  } catch (error) {
    return fail(error)
  }
}

export async function repayLoanAction(entryId: string): Promise<ActionState> {
  try {
    const user = await requireUser()
    const status = await repayLoan(user, String(entryId))
    refreshMatch()
    return { ok: true, status }
  } catch (error) {
    return fail(error)
  }
}

export async function confirmRepaymentAction(entryId: string): Promise<ActionState> {
  try {
    const user = await requireUser()
    await confirmRepayment(user, String(entryId))
    refreshMatch()
    return { ok: true }
  } catch (error) {
    return fail(error)
  }
}
