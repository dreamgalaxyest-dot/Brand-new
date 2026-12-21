'use server'

import { revalidatePath } from 'next/cache'
import { deleteNews, saveNews, validateNewsInput } from '@/lib/news'
import { checkUsername, getOrCreateProfile, saveProfile, setPlayerMode, validateProfileInput, type UsernameCheck } from '@/lib/profiles'
import { getViewerTier } from '@/lib/viewer'
import {
  backMatch,
  createScheduledMatch,
  setMatchStatus,
  validateMatchInput,
} from '@/lib/scheduled-matches'
import { HttpError, getSessionUser, requireUser } from '@/lib/session'

export type ActionState = { error?: string; ok?: boolean; id?: string }

function fail(error: unknown): ActionState {
  if (error instanceof HttpError) return { error: error.message }
  console.error('[actions] unexpected failure', error)
  return { error: 'Something went wrong. Please try again.' }
}

const field = (data: FormData, key: string) => {
  const value = data.get(key)
  return typeof value === 'string' ? value : ''
}

/** Live username availability lookup used by the onboarding and profile forms. */
export async function checkUsernameAction(tag: string): Promise<UsernameCheck> {
  const user = await getSessionUser()
  if (!user) return { available: false, verified: false, reason: 'Sign in to check usernames.' }
  try {
    return await checkUsername(String(tag).slice(0, 40), user.id)
  } catch (error) {
    console.error('[actions] username check failed', error)
    return { available: false, verified: false, reason: 'Could not check that name right now.' }
  }
}

/** Finishes sign-up: reserves the chosen username and stores location and the Competitor/Fan choice. */
export async function completeOnboardingAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  try {
    const user = await requireUser()
    const current = await getOrCreateProfile(user)
    const input = validateProfileInput({
      tag: field(formData, 'tag'),
      displayName: current.displayName,
      region: current.region,
      mainGame: current.mainGame,
      bio: current.bio,
      city: field(formData, 'city'),
      state: field(formData, 'state'),
      twitch: current.twitch,
      youtube: current.youtube,
      avatar: current.avatar,
    })
    if (!input.city || !input.state) throw new HttpError(400, 'City and state are required.')
    await saveProfile(user, input)
    await setPlayerMode(user, field(formData, 'mode'))
    revalidatePath('/', 'layout')
    return { ok: true }
  } catch (error) {
    return fail(error)
  }
}

export async function setModeAction(mode: string): Promise<ActionState> {
  try {
    const user = await requireUser()
    await setPlayerMode(user, mode)
    revalidatePath('/', 'layout')
    return { ok: true }
  } catch (error) {
    return fail(error)
  }
}

export async function createMatchAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  try {
    const user = await requireUser()
    const input = validateMatchInput({
      title: field(formData, 'title'),
      game: field(formData, 'game'),
      format: field(formData, 'format'),
      startsAt: field(formData, 'startsAt'),
      streamUrl: field(formData, 'streamUrl'),
    })
    const tier = await getViewerTier(user)
    const id = await createScheduledMatch(user, input, tier)
    revalidatePath('/crowdfund')
    revalidatePath('/')
    return { ok: true, id }
  } catch (error) {
    return fail(error)
  }
}

export async function backMatchAction(matchId: string, amount: number): Promise<ActionState> {
  try {
    const user = await requireUser()
    await backMatch(user, matchId, Number(amount))
    revalidatePath('/crowdfund')
    revalidatePath('/profile')
    revalidatePath('/')
    revalidatePath('/', 'layout')
    return { ok: true }
  } catch (error) {
    return fail(error)
  }
}

export async function setMatchStatusAction(matchId: string, status: string): Promise<ActionState> {
  try {
    const user = await requireUser()
    await setMatchStatus(user, matchId, status)
    revalidatePath('/crowdfund')
    return { ok: true }
  } catch (error) {
    return fail(error)
  }
}

export async function saveNewsAction(id: string | null, _prev: ActionState, formData: FormData): Promise<ActionState> {
  try {
    const user = await requireUser()
    const input = validateNewsInput({
      title: field(formData, 'title'),
      summary: field(formData, 'summary'),
      body: field(formData, 'body'),
      category: field(formData, 'category'),
      published: field(formData, 'published') === 'on',
    })
    const savedId = await saveNews(user, id, input)
    revalidatePath('/news')
    revalidatePath('/')
    revalidatePath('/admin/news')
    return { ok: true, id: savedId }
  } catch (error) {
    return fail(error)
  }
}

export async function deleteNewsAction(id: string): Promise<ActionState> {
  try {
    const user = await requireUser()
    await deleteNews(user, id)
    revalidatePath('/news')
    revalidatePath('/')
    revalidatePath('/admin/news')
    return { ok: true }
  } catch (error) {
    return fail(error)
  }
}
