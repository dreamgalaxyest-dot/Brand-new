import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { desc } from 'drizzle-orm'
import { DeleteUserDialog } from '@/components/admin/delete-user-dialog'
import { EmptyState, PageHeader, Panel } from '@/components/panel'
import { db } from '@/lib/db'
import { user as userTable } from '@/lib/db/schema'
import { isAdmin, getSessionUser } from '@/lib/session'

export const metadata: Metadata = { title: 'Users' }
export const dynamic = 'force-dynamic'

export default async function AdminUsersPage() {
  const me = await getSessionUser()
  if (!me) redirect('/sign-in?next=/admin/users')
  if (!isAdmin(me)) {
    return (
      <div className="mx-auto max-w-2xl">
        <EmptyState title="Admin access required" description="Only admins listed in ADMIN_EMAILS can manage users." />
      </div>
    )
  }
  const users = await db.select().from(userTable).orderBy(desc(userTable.createdAt)).limit(200)

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6">
      <PageHeader eyebrow="Admin" title="Users" description="Deleting a user removes their login and anonymizes their profile. Financial and audit records are kept." />
      <Panel title={`${users.length} accounts`} description="Includes QA and test accounts. Your own account cannot be deleted here.">
        <ul className="flex flex-col divide-y divide-border">
          {users.map((u) => {
            const self = u.id === me.id
            const protectedAdmin = isAdmin({ id: u.id, name: u.name, email: u.email })
            return (
              <li key={u.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <span className="flex min-w-0 flex-col">
                  <span className="truncate font-semibold">
                    {u.name}
                    {self ? <span className="ml-2 text-xs font-normal text-muted-foreground">(you)</span> : null}
                  </span>
                  <span className="truncate text-xs text-muted-foreground">
                    {u.email} · joined {u.createdAt.toLocaleDateString('en-US')}
                  </span>
                </span>
                <DeleteUserDialog userId={u.id} name={u.name} email={u.email} disabled={self || protectedAdmin} />
              </li>
            )
          })}
        </ul>
      </Panel>
    </div>
  )
}
