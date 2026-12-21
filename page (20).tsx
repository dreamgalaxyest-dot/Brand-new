import type { Metadata } from 'next'
import { PageHeader, Panel, EmptyState } from '@/components/panel'
import { MatchmakingQueue } from '@/components/matchmaking-queue'
import { MatchHistory } from '@/components/rank-widgets'
import { RankBadge } from '@/components/rank-badge'
import { getLeaderboard, getRecentMatches } from '@/lib/stats'
import { getViewer } from '@/lib/viewer'

export const metadata: Metadata = { title: 'Matchmaking' }

export default async function MatchmakingPage() {
  const viewer = await getViewer().catch(() => null)
  const [leaderboard, recentMatches] = await Promise.all([
    getLeaderboard(10),
    viewer ? getRecentMatches(viewer.userId) : Promise.resolve([]),
  ])

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-6">
      <PageHeader
        eyebrow="Play"
        title="Matchmaking"
        description="Queue for solo ranked lobbies or head-to-head 1v1 duels. Every result moves your skill rating."
      />
      <div className="grid gap-6 xl:grid-cols-3">
        <Panel title="Find a match" className="xl:col-span-2">
          <MatchmakingQueue />
        </Panel>
        <Panel title="Top players">
          {leaderboard.length === 0 ? (
            <EmptyState title="No ranked players yet" description="Verified match results will populate the ladder." />
          ) : (
            <ol className="flex flex-col gap-2">
              {leaderboard.map((p, i) => (
                <li key={p.userId} className="flex items-center gap-3 rounded-lg bg-secondary/50 px-3 py-2.5 text-sm">
                  <span className="w-5 font-display font-bold text-muted-foreground tabular-nums">{i + 1}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{p.tag}</p>
                    <p className="text-xs text-muted-foreground">{p.region}</p>
                  </div>
                  <RankBadge tier={p.rank} />
                  <span className="w-12 text-right font-display font-semibold tabular-nums">{p.rating}</span>
                </li>
              ))}
            </ol>
          )}
        </Panel>
      </div>
      <Panel title="Your recent matches">
        <MatchHistory matches={recentMatches} />
      </Panel>
    </div>
  )
}
