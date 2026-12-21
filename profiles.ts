import 'server-only'
import { HttpError, type SessionUser } from '@/lib/session'
import { TAG_PATTERN } from '@/lib/tag-pattern'

export type PlayerMode = 'competitor' | 'fan'

export type Profile = {
  userId: string
  mode: PlayerMode
  tag: string
  displayName: string
  region: string
  mainGame: string
  bio: string
  city: string
  state: string
  twitch: string
  youtube: string
  avatar: string
}

export type ProfileInput = Omit<Profile, 'userId' | 'mode'>

export type UsernameCheck = { available: boolean; verified: boolean; reason?: string }

// Stub store. Replace with the Firestore-backed implementation from the original project.
const store = new Map<string, Profile>()

function blankProfile(user: SessionUser): Profile {
  const name = user.name ?? ''
  return {
    userId: user.id,
    mode: 'fan',
    tag: '',
    displayName: name,
    region: '',
    mainGame: '',
    bio: '',
    city: '',
    state: '',
    twitch: '',
    youtube: '',
    avatar: '',
  }
}

export function validateProfileInput(raw: Partial<Record<keyof ProfileInput, string>>): ProfileInput {
  const tag = (raw.tag ?? '').trim()
  if (tag && !TAG_PATTERN.test(tag)) {
    throw new HttpError(400, 'Username must be 3-20 letters, numbers or underscores.')
  }
  const clean = (value: string | undefined, max: number) => (value ?? '').trim().slice(0, max)
  return {
    tag,
    displayName: clean(raw.displayName, 60),
    region: clean(raw.region, 60),
    mainGame: clean(raw.mainGame, 60),
    bio: clean(raw.bio, 280),
    city: clean(raw.city, 60),
    state: clean(raw.state, 60),
    twitch: clean(raw.twitch, 60),
    youtube: clean(raw.youtube, 100),
    avatar: clean(raw.avatar, 500),
  }
}

export async function getOrCreateProfile(user: SessionUser): Promise<Profile> {
  const existing = store.get(user.id)
  if (existing) return existing
  const created = blankProfile(user)
  store.set(user.id, created)
  return created
}

export async function getProfiles(userIds: string[]): Promise<Map<string, Profile>> {
  const result = new Map<string, Profile>()
  for (const id of userIds) {
    const profile = store.get(id)
    if (profile) result.set(id, profile)
  }
  return result
}

export async function saveProfile(user: SessionUser, input: ProfileInput): Promise<void> {
  const current = await getOrCreateProfile(user)
  store.set(user.id, { ...current, ...input })
}

export async function checkUsername(tag: string, userId: string): Promise<UsernameCheck> {
  const value = tag.trim()
  if (!TAG_PATTERN.test(value)) {
    return { available: false, verified: true, reason: 'Use 3-20 letters, numbers or underscores.' }
  }
  for (const [id, profile] of store) {
    if (id !== userId && profile.tag.toLowerCase() === value.toLowerCase()) {
      return { available: false, verified: true, reason: 'That username is taken.' }
    }
  }
  return { available: true, verified: true }
}

export async function setPlayerMode(user: SessionUser, mode: string): Promise<void> {
  if (mode !== 'competitor' && mode !== 'fan') throw new HttpError(400, 'Choose Competitor or Fan.')
  const current = await getOrCreateProfile(user)
  store.set(user.id, { ...current, mode })
}
