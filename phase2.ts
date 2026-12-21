'use server'

import { revalidatePath } from 'next/cache'
import { closeLounge, createLounge, joinLounge, leaveLounge, validateLoungeInput } from '@/lib/lounges'
import {
  cancelRequest,
  createSquad,
  leaveSquad,
  requestToJoin,
  setSquadOpen,
  validateJoinInput,
  validateSquadInput,
  voteOnRequest,
} from '@/lib/squads'
import { HttpError, requireUser } from '@/lib/session'
import type { ActionState } from '@/app/actions/phase1'

function fail(error: unknown): ActionState {
  if (error instanceof HttpError) return { error: error.message }
  console.error('[phase2 actions] unexpected failure', error)
  return { error: 'Something went wrong. Please try again.' }
}

const formObject = (data: FormData) => {
  const out: Record<string, unknown> = {}
  for (const [key, value] of data.entries()) if (typeof value === 'string') out[key] = value
  return out
}

export async function createLoungeAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  try {
    const user = await requireUser()
    const formats = formData.getAll('formats').filter((v): v is string => typeof v === 'string')
    const input = validateLoungeInput(formObject(formData), formats)
    const id = await createLounge(user, input)
    revalidatePath('/lounges', 'layout')
    return { ok: true, id }
  } catch (error) {
    return fail(error)
  }
}

export async function joinLoungeAction(id: string): Promise<ActionState> {
  try {
    await joinLounge(await requireUser(), String(id))
    revalidatePath('/lounges', 'layout')
    return { ok: true }
  } catch (error) {
    return fail(error)
  }
}

export async function leaveLoungeAction(id: string): Promise<ActionState> {
  try {
    await leaveLounge(await requireUser(), String(id))
    revalidatePath('/lounges', 'layout')
    return { ok: true }
  } catch (error) {
    return fail(error)
  }
}

export async function closeLoungeAction(id: string): Promise<ActionState> {
  try {
    await closeLounge(await requireUser(), String(id))
    revalidatePath('/lounges', 'layout')
    return { ok: true }
  } catch (error) {
    return fail(error)
  }
}

export async function createSquadAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  try {
    const user = await requireUser()
    const id = await createSquad(user, validateSquadInput(formObject(formData)))
    revalidatePath('/squads', 'layout')
    return { ok: true, id }
  } catch (error) {
    return fail(error)
  }
}

export async function requestToJoinSquadAction(squadId: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  try {
    const user = await requireUser()
    await requestToJoin(user, String(squadId), validateJoinInput(formObject(formData)))
    revalidatePath('/squads', 'layout')
    return { ok: true }
  } catch (error) {
    return fail(error)
  }
}

export async function voteOnRequestAction(squadId: string, applicantId: string, accept: boolean): Promise<ActionState> {
  try {
    await voteOnRequest(await requireUser(), String(squadId), String(applicantId), accept === true)
    revalidatePath('/squads', 'layout')
    return { ok: true }
  } catch (error) {
    return fail(error)
  }
}

export async function cancelSquadRequestAction(squadId: string): Promise<ActionState> {
  try {
    await cancelRequest(await requireUser(), String(squadId))
    revalidatePath('/squads', 'layout')
    return { ok: true }
  } catch (error) {
    return fail(error)
  }
}

export async function setSquadOpenAction(squadId: string, open: boolean): Promise<ActionState> {
  try {
    await setSquadOpen(await requireUser(), String(squadId), open === true)
    revalidatePath('/squads', 'layout')
    return { ok: true }
  } catch (error) {
    return fail(error)
  }
}

export async function leaveSquadAction(squadId: string): Promise<ActionState> {
  try {
    await leaveSquad(await requireUser(), String(squadId))
    revalidatePath('/squads', 'layout')
    return { ok: true }
  } catch (error) {
    return fail(error)
  }
}
