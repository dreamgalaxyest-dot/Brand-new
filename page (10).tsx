import type { Metadata } from 'next'
import { CreateMatchForm } from '@/components/create-match-form'
import { MatchCard } from '@/components/match-card'
import { EmptyState, PageHeader, Panel } from '@/components/panel'
import { DailyProgressTracker } from '@/components/daily-progress'
import { getDailyProgress } from '@/lib/points'
import { getViewer } from '@/lib/viewer'
import { getBackedMatchIds, listScheduledMatches } from '@/lib/scheduled-matches'
import { getSessionUser } from '@/lib/session'
import { BACKER_GATE, formatDollars } from '@/lib/progression'

export const metadata: Metadata = { title: 'Match Schedule & Crowdfund' }

export default async function CrowdfundPage() {
  const [matches, user] = await Promise.all([listScheduledMatches(), getSessionUser()])
  const [backed, viewer, daily] = user
    ? await Promise.all([getBackedMatchIds(user.id, matches.map((m) => m.id)), getViewer(), getDailyProgress(user.id)])
    : [new Set<string>(), null, null]
  const mode = viewer?.mode ?? 'competitor'
  const remainingCents = viewer && daily && mode === 'competitor' ? daily.remainingCents : null
  const open = matches.filter((m) => m.status !== 'complete')
  const done = matches.filter((m) => m.status === 'complete')
  const totals = [
    { label: 'Open matches', value: open.length },
    { label: 'Backers pledged', value: open.reduce((n, m) => n + m.backerCount, 0) },
    { label: 'Raised', value: formatDollars(open.reduce((n, m) => n + m.raisedCents, 0)) },
  ]

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-6">
      <PageHeader
        eyebrow="Crowdfund"
        title="Match schedule & live queue"
        description={`Every match needs ${BACKER_GATE} backers before it can start. Back the matchups you want to watch.`}
      />

      <dl className="grid grid-cols-3 gap-4">
        {totals.map((t) => (
          <div key={t.label} className="rounded-xl border border-border bg-card p-4">
            <dt className="text-xs text-muted-foreground">{t.label}</dt>
            <dd className="mt-1 font-display text-2xl font-bold tabular-nums">{t.value}</dd>
          </div>
        ))}
      </dl>

      {daily ? (
        <Panel title="Daily backing progress" description="Players backed, spend and what is left of your $25.00 day.">
          <DailyProgressTracker progress={daily} mode={mode} />
        </Panel>
      ) : null}

      <Panel title="Open matches" description="Backing is a pledge for now; card payments connect with Stripe in the next phase.">
        {open.length ? (
          <div className="grid gap-4 lg:grid-cols-2">
            {open.map((m) => (
              <MatchCard
                key={m.id}
                match={m}
                viewerId={user?.id ?? null}
                backed={backed.has(m.id)}
                mode={mode}
                remainingCents={remainingCents}
              />
            ))}
          </div>
        ) : (
          <EmptyState title="No matches scheduled" description="Be the first to schedule a match and open it for backers." />
        )}
      </Panel>

      {user ? (
        <Panel title="Schedule a match" description="Your tier sets the minimum backing amount shown to backers.">
          <CreateMatchForm />
        </Panel>
      ) : null}

      {done.length ? (
        <Panel title="Completed matches">
          <div className="grid gap-4 lg:grid-cols-2">
            {done.map((m) => (
              <MatchCard key={m.id} match={m} viewerId={user?.id ?? null} backed={backed.has(m.id)} compact />
            ))}
          </div>
        </Panel>
      ) : null}
    </div>
  )
}
