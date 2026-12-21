import 'server-only'
import { firestore, isFirebaseConfigured } from '@/lib/firebase'
import { HttpError, isAdmin, type SessionUser } from '@/lib/session'

export const STAFF_ROLES = ['super', 'news', 'broadcast', 'moderation'] as const
export type StaffRole = (typeof STAFF_ROLES)[number]

/**
 * Role-based access: ADMIN_EMAILS accounts are super admins; everyone else needs a Firestore
 * `staff/{userId}` document whose `roles` array includes the requested role (or `super`).
 */
export async function hasStaffRole(user: SessionUser | null, role: StaffRole): Promise<boolean> {
  if (!user) return false
  if (isAdmin(user)) return true
  if (!isFirebaseConfigured()) return false
  try {
    const snap = await firestore().collection('staff').doc(user.id).get()
    const roles: unknown = snap.data()?.roles
    return Array.isArray(roles) && (roles.includes('super') || roles.includes(role))
  } catch (error) {
    console.error('[roles] lookup failed', error)
    return false
  }
}

export async function requireStaffRole(user: SessionUser, role: StaffRole): Promise<void> {
  if (!(await hasStaffRole(user, role))) throw new HttpError(403, 'You do not have permission to do that.')
}

const isStaffRole = (value: unknown): value is StaffRole => STAFF_ROLES.some((r) => r === value)

/** Roles this user holds. ADMIN_EMAILS accounts are always `super`. */
export async function getStaffRoles(user: SessionUser | null): Promise<StaffRole[]> {
  if (!user) return []
  if (isAdmin(user)) return ['super']
  if (!isFirebaseConfigured()) return []
  try {
    const roles = (await firestore().collection('staff').doc(user.id).get()).data()?.roles
    return Array.isArray(roles) ? roles.filter(isStaffRole) : []
  } catch (error) {
    console.error('[roles] lookup failed', error)
    return []
  }
}

export type StaffMember = { userId: string; email: string; name: string; roles: StaffRole[] }

export async function listStaff(): Promise<StaffMember[]> {
  if (!isFirebaseConfigured()) return []
  const snap = await firestore().collection('staff').limit(100).get()
  return snap.docs.map((doc) => {
    const d = doc.data()
    return {
      userId: doc.id,
      email: String(d.email ?? ''),
      name: String(d.name ?? ''),
      roles: Array.isArray(d.roles) ? d.roles.filter(isStaffRole) : [],
    }
  })
}

/** Super admins delegate roles by account email. An empty role list removes the person from staff. */
export async function setStaffRoles(actor: SessionUser, rawEmail: unknown, rawRoles: unknown[]): Promise<void> {
  await requireStaffRole(actor, 'super')
  if (!isFirebaseConfigured()) throw new HttpError(503, 'Firestore is not configured yet.')
  const email = typeof rawEmail === 'string' ? rawEmail.trim().toLowerCase() : ''
  if (!email || email.length > 254) throw new HttpError(400, 'Enter the account email.')
  const roles = [...new Set(rawRoles.filter(isStaffRole))]
  const { db } = await import('@/lib/db')
  const { user: userTable } = await import('@/lib/db/schema')
  const { eq } = await import('drizzle-orm')
  const [target] = await db.select().from(userTable).where(eq(userTable.email, email)).limit(1)
  if (!target) throw new HttpError(404, 'No account uses that email. They need to sign up first.')
  if (target.id === actor.id) throw new HttpError(400, 'You cannot change your own roles.')
  const ref = firestore().collection('staff').doc(target.id)
  if (roles.length === 0) await ref.delete()
  else await ref.set({ roles, email: target.email, name: target.name, updatedBy: actor.id, updatedAt: new Date() })
  const { logAudit } = await import('@/lib/audit')
  await logAudit(actor, 'staff.set', { target: target.email, roles })
}
