import Image from 'next/image'
import Link from 'next/link'
import { Trophy } from 'lucide-react'
import { buttonVariants } from '@/components/ui/button'
import { EmptyState, Panel, StatusPill } from '@/components/panel'
import { BrandMark } from '@/components/brand-mark'
import { LiveBracket } from '@/components/live-bracket'
import { MatchmakingQueue } from '@/components/matchmaking-queue'
import { MatchCard } from '@/components/match-card'
import { StreamEmbed } from '@/components/stream-embed'
import { NewsList } from '@/components/news-list'
import { RankProgress, MatchHistory } from '@/components/rank-widgets'
import { getBracketWithFallback } from '@/lib/bracket'
import { getFeaturedMatch } from '@/lib/broadcast'
import { listPublishedNews } from '@/lib/news'
import { getBackedMatchIds, listScheduledMatches } from '@/lib/scheduled-matches'
import { listEvents } from '@/lib/events'
import { getRecentMatches } from '@/lib/stats'
import { getViewer } from '@/lib/viewer'
import { cn } from '@/lib/utils'

export default async function DashboardPage() {
  const [viewer, events, matches, newsPosts, pinned] = await Promise.all([
    getViewer().catch(() => null),
    listEvents(),
    listScheduledMatches(['crowdfunding', 'funded', 'live']).catch(() => []),
    listPublishedNews(3).catch(() => []),
    getFeaturedMatch().catch(() => null),
  ])
  const featured = pinned ?? matches.find((m) => m.status === 'live' && m.stream) ?? null
  const backed = viewer
    ? await getBackedMatchIds(viewer.userId, matches.map((m) => m.id)).catch(() => new Set<string>())
    : new Set<string>()
  const live = events.find((e) => e.status === 'live') ?? events[0] ?? null
  const [bracket, recentMatches] = await Promise.all([
    live ? getBracketWithFallback(live.id) : Promise.resolve([]),
    viewer ? getRecentMatches(viewer.userId, 3) : Promise.resolve([]),
  ])
  const played = viewer ? viewer.wins + viewer.losses : 0

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-6">
      <section className="relative flex flex-col-reverse items-center gap-8 overflow-hidden rounded-2xl border border-primary/30 p-6 md:flex-row md:items-center md:justify-between md:p-10">
        <Image
          src="/images/dg-logo.jpg"
          alt=""
          fill
          priority
          sizes="(min-width: 1280px) 1280px, 100vw"
          className="scale-125 object-cover blur-2xl"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-background via-background/80 to-background/30 md:bg-gradient-to-r md:from-background md:via-background/80 md:to-transparent" />
        <div className="relative flex w-full flex-col gap-5 md:max-w-xl">
          <div className="flex items-center gap-2">
            {live ? <StatusPill status={live.status} /> : null}
            <span className="text-sm text-muted-foreground">{live ? live.name : 'No live event right now'}</span>
          </div>
          <h1 className="max-w-xl text-3xl font-bold text-balance md:text-5xl">
            {viewer ? (
              <>
                Welcome back, <span className="text-accent">{viewer.tag}</span>
              </>
            ) : (
              <>
                Compete in <span className="text-accent">Dream Galaxy</span>
              </>
            )}
          </h1>
          <p className="max-w-lg text-pretty text-muted-foreground">
            {viewer
              ? 'Jump into a ranked queue, follow live brackets and climb the ladder with every verified result.'
              : 'Sign in to queue for ranked matches, track your skill rating and follow live tournament brackets.'}
          </p>
          <div className="flex flex-wrap gap-3">
            <Link href="/tournaments" className={cn(buttonVariants({ size: 'lg' }), 'px-5')}>
              <Trophy aria-hidden="true" />
              View live bracket
            </Link>
            <Link href="/matchmaking" className={cn(buttonVariants({ variant: 'outline', size: 'lg' }), 'px-5')}>
              Queue up
            </Link>
          </div>
          <dl className="mt-2 grid max-w-xl grid-cols-3 gap-4">
            {[
              { label: 'Win rate', value: played > 0 && viewer ? `${Math.round((viewer.wins / played) * 100)}%` : '—' },
              { label: 'Record', value: viewer ? `${viewer.wins}–${viewer.losses}` : '—' },
              { label: 'Matches', value: viewer ? viewer.matchesPlayed : '—' },
            ].map((s) => (
              <div key={s.label} className="rounded-xl border border-border bg-card/70 p-3 backdrop-blur">
                <dt className="text-xs text-muted-foreground">{s.label}</dt>
                <dd className="mt-1 font-display text-xl font-bold tabular-nums">{s.value}</dd>
              </div>
            ))}
          </dl>
        </div>
        <BrandMark
          className="hero-mark relative size-48 md:size-64 xl:size-80"
          sizes="(min-width: 1280px) 320px, (min-width: 768px) 256px, 192px"
          priority
        />
      </section>

      <div className="grid gap-6 xl:grid-cols-3">
        <Panel
          title="Live bracket"
          description={live ? `${live.name} · ${live.format}` : undefined}
          href="/tournaments"
          hrefLabel="Full bracket"
          className="xl:col-span-2"
        >
          {live ? (
            <LiveBracket tournamentId={live.id} initialMatches={bracket} focusTag={viewer?.tag} />
          ) : (
            <EmptyState
              icon={Trophy}
              title="No events yet"
              description="Once an organizer creates an event, its live bracket will show up here."
            />
          )}
        </Panel>
        <Panel title="Your rank" href="/profile" hrefLabel="Profile">
          {viewer ? (
            <>
              <RankProgress rating={viewer.totalPoints} tier={viewer.tier} position={viewer.position} />
              <div className="mt-6">
                <h3 className="mb-3 text-sm font-semibold text-muted-foreground">Recent matches</h3>
                <MatchHistory matches={recentMatches} />
              </div>
            </>
          ) : (
            <EmptyState title="Sign in to see your rank" description="Your skill rating and recent matches appear here.">
              <Link href="/sign-in" className={cn(buttonVariants({ size: 'sm' }), 'px-4')}>
                Sign in
              </Link>
            </EmptyState>
          )}
        </Panel>
      </div>

      {featured ? (
        <Panel
          title="Main Broadcast"
          description={`${featured.title} · ${featured.game}`}
          href={`/crowdfund/${featured.id}`}
          hrefLabel="Match page"
        >
          <StreamEmbed source={featured.stream} title={featured.title} />
        </Panel>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-3">
        <Panel
          title="Matchmaking"
          description="Jump into solo ranked or a 1v1 duel."
          href="/matchmaking"
          hrefLabel="Queues"
          className="xl:col-span-2"
        >
          <MatchmakingQueue compact />
        </Panel>
        <Panel title="News & updates" href="/news">
          <NewsList items={newsPosts} />
        </Panel>
      </div>

      <Panel
        title="Match schedule & crowdfund queue"
        description="Every match needs 100 backers before it starts."
        href="/crowdfund"
      >
        {matches.length ? (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {matches.slice(0, 6).map((m) => (
              <MatchCard key={m.id} match={m} viewerId={viewer?.userId ?? null} backed={backed.has(m.id)} compact />
            ))}
          </div>
        ) : (
          <EmptyState title="No matches scheduled" description="Scheduled matches open for backing will appear here." />
        )}
      </Panel>
    </div>
  )
}
