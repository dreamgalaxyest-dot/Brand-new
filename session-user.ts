import 'server-only'
import { auth } from '@/lib/auth'

export type LiveUser = { id: string; name: string }

/** Resolves the signed-in Better Auth user; any lookup failure is treated as signed out (fail closed). */
export async function getLiveUser(requestHeaders: Headers): Promise<LiveUser | null> {
  try {
    const session = await auth.api.getSession({ headers: requestHeaders })
    if (!session?.user) return null
    return { id: session.user.id, name: session.user.name }
  } catch (error) {
    console.error('[live] session lookup failed', error)
    return null
  }
}
