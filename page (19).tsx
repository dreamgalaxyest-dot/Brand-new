import { GoLiveButton } from '@/components/go-live-button'
import type { Metadata } from 'next'
import Link from 'next/link'
import { Radio } from 'lucide-react'
import { MatchCard } from '@/components/match-card'
import { EmptyState, PageHeader } from '@/components/panel'
import { getBackedMatchIds, listScheduledMatches, type ScheduledStatus } from '@/lib/scheduled-matches'
import { cn } from '@/lib/utils'
import { getViewer } from '@/lib/viewer'

export const metadata: Metadata = { title: 'Matches' }
export const dynamic = 'force-dynamic'

const VIEWS = {
  live: { label: 'Live now', statuses: ['live'] as ScheduledStatus[], empty: 'No matches are live right now.' },
  upcoming: {
    label: 'Upcoming',
    statuses: ['crowdfunding', 'funded'] as ScheduledStatus[],
    empty: 'No upcoming matches. Check back soon.',
  },
  completed: { label: 'Completed', statuses: ['complete'] as ScheduledStatus[], empty: 'No completed matches yet.' },
}
type ViewId = keyof typeof VIEWS

export default async function MatchesPage({ searchParams }: { searchParams: Promise<{ view?: string; game?: string }> }) {
  const params = await searchParams
  const view: ViewId = params.view === 'upcoming' || params.view === 'completed' ? params.view : 'live'
  const [viewer, all] = await Promise.all([getViewer().catch(() => null), listScheduledMatches(VIEWS[view].statuses, 100).catch(() => [])])
  const games = [...new Set(all.map((m) => m.game))].sort()
  const game = games.find((g) => g === params.game)
  const matches = game ? all.filter((m) => m.game === game) : all
  const backed = viewer ? await getBackedMatchIds(viewer.userId, matches.map((m) => m.id)).catch(() => new Set<string>()) : new Set<string>()

  const href = (v: string, g?: string) => `/matches?view=${v}${g ? `&game=${encodeURIComponent(g)}` : ''}`
  const chip = (active: boolean) =>
    cn(
      'rounded-full border border-border px-3 py-1.5 text-xs font-medium text-muted-foreground hover:text-foreground',
      active && 'border-primary/50 bg-primary/15 text-foreground',
    )

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-6">
      <PageHeader eyebrow="Watch" title="Matches" description="Live broadcasts, the upcoming schedule and the archive of completed matches." />
      <div className="flex flex-wrap gap-3">
        <GoLiveButton />
        <GoLiveButton notForFame label="Go Live: Not for Fame" />
      </div>
      <nav aria-label="Match view" className="flex flex-wrap gap-2">
        {(Object.keys(VIEWS) as ViewId[]).map((id) => (
          <Link key={id} href={href(id, game)} aria-current={id === view ? 'page' : undefined} className={chip(id === view)}>
            {VIEWS[id].label}
          </Link>
        ))}
      </nav>
      {games.length > 1 ? (
        <nav aria-label="Filter by game" className="flex flex-wrap gap-2">
          <Link href={href(view)} className={chip(!game)}>
            All games
          </Link>
          {games.map((g) => (
            <Link key={g} href={href(view, g)} aria-current={g === game ? 'page' : undefined} className={chip(g === game)}>
              {g}
            </Link>
          ))}
        </nav>
      ) : null}
      {matches.length ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {matches.map((m) => (
            <MatchCard key={m.id} match={m} viewerId={viewer?.userId ?? null} backed={backed.has(m.id)} compact />
          ))}
        </div>
      ) : (
        <EmptyState icon={Radio} title={VIEWS[view].empty} description="Hosts schedule matches from the crowdfund page." />
      )}
    </div>
  )
}
