import { checkUsername, getOrCreateProfile, saveProfile, validateProfileInput } from '@/lib/profiles'
import { HttpError, errorResponse, requireUser } from '@/lib/session'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  try {
    const user = await requireUser()
    const candidate = new URL(request.url).searchParams.get('checkTag')
    if (candidate !== null) {
      return Response.json(await checkUsername(candidate, user.id), { headers: { 'Cache-Control': 'no-store' } })
    }
    const profile = await getOrCreateProfile(user)
    return Response.json(
      { tag: profile.tag, displayName: profile.displayName, bio: profile.bio, avatar: profile.avatar, email: user.email },
      { headers: { 'Cache-Control': 'no-store' } },
    )
  } catch (error) {
    return errorResponse(error)
  }
}

/** Updates only the account-level fields; every other profile field keeps its stored value. */
export async function PATCH(request: Request) {
  try {
    const user = await requireUser()
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
    if (!body) throw new HttpError(400, 'Invalid request.')
    const current = await getOrCreateProfile(user)
    const pick = (key: 'tag' | 'displayName' | 'bio' | 'avatar') => (typeof body[key] === 'string' ? (body[key] as string) : current[key])
    const input = validateProfileInput({
      ...current,
      tag: pick('tag'),
      displayName: pick('displayName'),
      bio: pick('bio'),
      avatar: pick('avatar'),
    })
    await saveProfile(user, input)
    return Response.json({ ok: true, tag: input.tag })
  } catch (error) {
    return errorResponse(error)
  }
}
