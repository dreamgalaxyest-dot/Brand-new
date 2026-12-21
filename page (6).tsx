import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { StaffForm } from '@/components/admin-controls'
import { EmptyState, PageHeader, Panel } from '@/components/panel'
import { STAFF_ROLES, hasStaffRole, listStaff } from '@/lib/roles'
import { getSessionUser } from '@/lib/session'

export const metadata: Metadata = { title: 'Staff & roles' }
export const dynamic = 'force-dynamic'

export default async function AdminStaffPage() {
  const user = await getSessionUser()
  if (!user) redirect('/sign-in?next=/admin/staff')
  if (!(await hasStaffRole(user, 'super'))) {
    return (
      <div className="mx-auto max-w-2xl">
        <EmptyState title="Super admin access required" description="Only super admins can manage staff roles." />
      </div>
    )
  }
  const staff = await listStaff().catch(() => [])

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <PageHeader eyebrow="Admin" title="Staff & roles" description="Grant or remove access by account email. The person must already have signed up." />
      <Panel title="Set roles">
        <StaffForm roles={STAFF_ROLES} />
      </Panel>
      <Panel title="Current staff">
        {staff.length ? (
          <ul className="flex flex-col divide-y divide-border">
            {staff.map((s) => (
              <li key={s.userId} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <span className="flex flex-col">
                  <span className="font-semibold">{s.name || s.email}</span>
                  <span className="text-xs text-muted-foreground">{s.email}</span>
                </span>
                <span className="text-sm capitalize text-muted-foreground">{s.roles.join(', ')}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">No delegated staff yet. ADMIN_EMAILS accounts are always super admins.</p>
        )}
      </Panel>
    </div>
  )
}
