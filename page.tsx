import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { CloseLoungeButton, MatchStatusControl } from '@/components/admin-controls'
import { CancelMatchDialog } from '@/components/admin/cancel-match-dialog'
import { EmptyState, PageHeader, Panel } from '@/components/panel'
import { listLounges } from '@/lib/lounges'
import { hasStaffRole } from '@/lib/roles'
import { listScheduledMatches } from '@/lib/scheduled-matches'
import { getSessionUser } from '@/lib/session'

export const metadata: Metadata = { title: 'Moderation' }
export const dynamic = 'force-dynamic'

export default async function AdminModerationPage() {
  const user = await getSessionUser()
  if (!user) redirect('/sign-in?next=/admin/moderation')
  if (!(await hasStaffRole(user, 'moderation'))) {
    return (
      <div className="mx-auto max-w-2xl">
        <EmptyState title="Moderation access required" description="Ask a super admin to grant your account the moderation role." />
      </div>
    )
  }
  const [lounges, matches] = await Promise.all([
    listLounges().catch(() => []),
    listScheduledMatches(undefined, 60).catch(() => []),
  ])
  const open = lounges.filter((l) => l.status === 'open')

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6">
      <PageHeader eyebrow="Admin" title="Moderation" description="Every action here is written to the audit log." />
      <Panel title="Open lounges" description="Closing a lounge removes it from the directory for everyone.">
        {open.length ? (
          <ul className="flex flex-col divide-y divide-border">
            {open.map((l) => (
              <li key={l.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <span className="flex flex-col">
                  <span className="font-semibold">{l.name}</span>
                  <span className="text-xs text-muted-foreground">
                    {l.gameTitle} · host {l.hostName} · {l.playerCount} players
                  </span>
                </span>
                <CloseLoungeButton id={l.id} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">No open lounges.</p>
        )}
      </Panel>
      <Panel title="Scheduled matches" description="Correct a match that is stuck in the wrong state.">
        {matches.length ? (
          <ul className="flex flex-col divide-y divide-border">
            {matches.map((m) => (
              <li key={m.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <span className="flex flex-col">
                  <span className="font-semibold">{m.title}</span>
                  <span className="text-xs text-muted-foreground">
                    {m.game} · host {m.hostName} · {m.backerCount} backers
                  </span>
                </span>
                <span className="flex flex-wrap items-start gap-2">
                  <MatchStatusControl matchId={m.id} status={m.status} />
                  <CancelMatchDialog matchId={m.id} title={m.title} disabled={m.status === 'cancelled' || m.status === 'complete'} />
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">No scheduled matches.</p>
        )}
      </Panel>
    </div>
  )
}
