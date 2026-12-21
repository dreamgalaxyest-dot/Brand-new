import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { ClearFeaturedButton, FeatureButton } from '@/components/admin-controls'
import { EmptyState, PageHeader, Panel } from '@/components/panel'
import { StreamEmbed } from '@/components/stream-embed'
import { getFeaturedMatch } from '@/lib/broadcast'
import { hasStaffRole } from '@/lib/roles'
import { listScheduledMatches } from '@/lib/scheduled-matches'
import { getSessionUser } from '@/lib/session'

export const metadata: Metadata = { title: 'Main Broadcast' }
export const dynamic = 'force-dynamic'

export default async function AdminBroadcastPage() {
  const user = await getSessionUser()
  if (!user) redirect('/sign-in?next=/admin/broadcast')
  if (!(await hasStaffRole(user, 'broadcast'))) {
    return (
      <div className="mx-auto max-w-2xl">
        <EmptyState title="Broadcast access required" description="Ask a super admin to grant your account the broadcast role." />
      </div>
    )
  }
  const [featured, candidates] = await Promise.all([
    getFeaturedMatch().catch(() => null),
    listScheduledMatches(['live', 'funded', 'crowdfunding'], 100).catch(() => []),
  ])
  const streamable = candidates.filter((m) => m.stream && m.id !== featured?.id)

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6">
      <PageHeader
        eyebrow="Admin"
        title="Main Broadcast"
        description="Pin any match with a stream to the dashboard. With nothing pinned, the first live match is shown."
      />
      <Panel title="Currently featured" description={featured ? `${featured.title} · ${featured.game}` : 'Nothing pinned'}>
        {featured ? (
          <div className="flex flex-col gap-4">
            <StreamEmbed source={featured.stream} title={featured.title} />
            <ClearFeaturedButton />
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">The dashboard falls back to the first live match with a stream.</p>
        )}
      </Panel>
      <Panel title="Matches with a stream">
        {streamable.length ? (
          <ul className="flex flex-col divide-y divide-border">
            {streamable.map((m) => (
              <li key={m.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <span className="flex flex-col">
                  <span className="font-semibold">{m.title}</span>
                  <span className="text-xs text-muted-foreground capitalize">
                    {m.game} · {m.status}
                  </span>
                </span>
                <FeatureButton matchId={m.id} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">No scheduled matches have a stream attached.</p>
        )}
      </Panel>
    </div>
  )
}
