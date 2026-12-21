import type { Metadata } from 'next'
import Link from 'next/link'
import { AuditLogEditor } from '@/components/admin/audit-log-editor'
import { redirect } from 'next/navigation'
import { Banknote, Newspaper, Radio, ShieldAlert, UsersRound } from 'lucide-react'
import { EmptyState, PageHeader, Panel } from '@/components/panel'
import { listAudit } from '@/lib/audit'
import { getStaffRoles, type StaffRole } from '@/lib/roles'
import { getSessionUser } from '@/lib/session'

export const metadata: Metadata = { title: 'Admin' }
export const dynamic = 'force-dynamic'

const SECTIONS: { href: string; title: string; description: string; role: StaffRole; icon: typeof Radio }[] = [
  { href: '/admin/news', title: 'News editor', description: 'Write and publish platform news.', role: 'news', icon: Newspaper },
  { href: '/admin/broadcast', title: 'Main Broadcast', description: 'Choose the stream featured on the dashboard.', role: 'broadcast', icon: Radio },
  { href: '/admin/moderation', title: 'Moderation', description: 'Close lounges and fix match statuses.', role: 'moderation', icon: ShieldAlert },
  { href: '/admin/matches', title: 'Match control', description: 'Force start, stop or delete any match in real time.', role: 'moderation', icon: ShieldAlert },
  { href: '/admin/results', title: 'Match results', description: 'Verify results submitted by players and award points.', role: 'moderation', icon: ShieldAlert },
  { href: '/admin/support', title: 'Support tickets', description: 'Reply to player support requests.', role: 'moderation', icon: ShieldAlert },
  { href: '/admin/payouts', title: 'Payouts', description: 'Queue, approve and send weekly payouts.', role: 'super', icon: Banknote },
  { href: '/admin/users', title: 'Users', description: 'Review accounts and delete test or abusive users.', role: 'super', icon: UsersRound },
  { href: '/admin/staff', title: 'Staff & roles', description: 'Delegate access to other accounts.', role: 'super', icon: UsersRound },
]

export default async function AdminPage() {
  const user = await getSessionUser()
  if (!user) redirect('/sign-in?next=/admin')
  const roles = await getStaffRoles(user)
  if (roles.length === 0) {
    return (
      <div className="mx-auto max-w-2xl">
        <EmptyState title="Staff access required" description="Ask a super admin to grant your account a role." />
      </div>
    )
  }
  const isSuper = roles.includes('super')
  const visible = SECTIONS.filter((s) => isSuper || roles.includes(s.role))
  const audit = isSuper ? await listAudit().catch(() => []) : []

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6">
      <PageHeader eyebrow="Admin" title="Control room" description={`Your roles: ${roles.join(', ')}.`} />
      <div className="grid gap-4 sm:grid-cols-2">
        {visible.map(({ href, title, description, icon: Icon }) => (
          <Link key={href} href={href} className="flex gap-4 rounded-xl border border-border bg-card/70 p-5 transition-colors hover:border-primary/50">
            <Icon className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden="true" />
            <span className="flex flex-col gap-1">
              <span className="font-display font-semibold">{title}</span>
              <span className="text-sm text-muted-foreground">{description}</span>
            </span>
          </Link>
        ))}
      </div>
      {isSuper ? (
        <Panel title="Audit log" description="Open an entry to review its details. Edits keep the original on record.">
          <AuditLogEditor entries={audit} />
        </Panel>
      ) : null}
    </div>
  )
}
