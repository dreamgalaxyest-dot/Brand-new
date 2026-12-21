import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { EmptyState, PageHeader, Panel } from '@/components/panel'
import { MatchControlPanel } from '@/components/admin/match-control-panel'
import { hasStaffRole } from '@/lib/roles'
import { getSessionUser } from '@/lib/session'

export const metadata: Metadata = { title: 'Match control' }
export const dynamic = 'force-dynamic'

export default async function AdminMatchesPage() {
  const user = await getSessionUser()
  if (!user) redirect('/sign-in?next=/admin/matches')
  if (!(await hasStaffRole(user, 'moderation'))) {
    return (
      <div className="mx-auto max-w-2xl">
        <EmptyState title="Admin access required" description="Only admins can override match state." />
      </div>
    )
  }
  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6">
      <PageHeader eyebrow="Admin" title="Match control" description="Live view of every match. Force start skips the backer requirement; stop and delete take effect immediately and notify everyone involved." />
      <Panel title="All matches">
        <MatchControlPanel />
      </Panel>
    </div>
  )
}
