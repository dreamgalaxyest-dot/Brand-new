import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import { AutoRefresh } from '@/components/auto-refresh'
import { ExtraOfferForm } from '@/components/extra-offer-form'
import { OfferList } from '@/components/extra-offer-list'
import { JoinControl } from '@/components/join-control'
import { MatchCard } from '@/components/match-card'
import { EmptyState, PageHeader, Panel } from '@/components/panel'
import { getAccountLock } from '@/lib/account-lock'
import { listMatchOffers } from '@/lib/extra-backing'
import { FORMAT_PLAYERS, interestCapFor } from '@/lib/extra-terms'
import { getDailyProgress } from '@/lib/points'
import { formatDollars } from '@/lib/progression'
import { getBackedMatchIds, getScheduledMatch } from '@/lib/scheduled-matches'
import { getSessionUser } from '@/lib/session'
import { getViewer } from '@/lib/viewer'

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params
  const match = await getScheduledMatch(id)
  return { title: match ? match.title : 'Match not found' }
}

export default async function MatchDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const [match, user] = await Promise.all([getScheduledMatch(id), getSessionUser()])
  if (!match) notFound()

  const [offers, viewer, backed, daily, lock] = await Promise.all([
    listMatchOffers(match.id),
    user ? getViewer() : null,
    user ? getBackedMatchIds(user.id, [match.id]) : new Set<string>(),
    user ? getDailyProgress(user.id) : null,
    user ? getAccountLock(user.id).catch(() => null) : null,
  ])

  const mode = viewer?.mode ?? 'competitor'
  const remainingCents = viewer && daily && mode === 'competitor' ? daily.remainingCents : null
  const isPlayer = !!user && match.players.some((p) => p.id === user.id)
  const isHost = user?.id === match.hostId
  const slots = FORMAT_PLAYERS[match.format]
  const slotsOpen = match.status === 'crowdfunding' || match.status === 'funded'
  const full = match.players.length >= slots.max
  const live = match.status === 'live'
  const locked = lock?.locked ?? false

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6">
      <Link href="/crowdfund" className="flex w-fit items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden="true" />
        All matches
      </Link>
      <PageHeader
        eyebrow="Match"
        title={match.title}
        description={`Hosted by ${match.hostName}. ${formatDollars(match.extraRaisedCents)} in extra backing so far.`}
      />
      <AutoRefresh />

      <MatchCard
        match={match}
        viewerId={user?.id ?? null}
        backed={backed.has(match.id)}
        mode={mode}
        remainingCents={remainingCents}
        linked={false}
      />

      <Panel
        title="Players"
        description={`${match.players.length} of ${slots.max} ${slots.max === 1 ? 'slot' : 'slots'} filled. Needs ${slots.min} to go live.`}
        action={
          slotsOpen ? (
            <JoinControl
              matchId={match.id}
              signedIn={!!user}
              joined={isPlayer}
              isHost={isHost}
              full={full}
              canJoin={mode === 'competitor' && !locked}
            />
          ) : null
        }
      >
        <ul className="flex flex-wrap gap-2">
          {match.players.map((player) => (
            <li key={player.id} className="rounded-full border border-border bg-secondary/40 px-3 py-1 text-sm">
              {player.name}
              {player.id === match.hostId ? <span className="ml-1.5 text-xs text-muted-foreground">Host</span> : null}
            </li>
          ))}
        </ul>
        {locked && slotsOpen ? (
          <p role="alert" className="mt-3 text-sm text-destructive">
            Your account is locked for overdue repayments, so you cannot join matches.
          </p>
        ) : null}
      </Panel>

      <Panel
        title="Extra backing"
        description="While a match is live, backers can add extra money for every player. Players must all accept before it takes effect."
      >
        {live ? (
          user && !isPlayer ? (
            locked ? (
              <p role="alert" className="mb-5 text-sm text-destructive">
                Your account is locked for overdue repayments, so you cannot offer extra backing.
              </p>
            ) : (
              <div className="mb-6">
                <ExtraOfferForm
                  matchId={match.id}
                  playerCount={match.players.length}
                  mode={mode}
                  interestCap={interestCapFor(viewer?.tier ?? 'Bronze')}
                  tierLabel={viewer?.tier ?? 'Bronze'}
                />
              </div>
            )
          ) : !user ? (
            <p className="mb-5 text-sm text-muted-foreground">
              <Link href={`/sign-in?next=/crowdfund/${match.id}`} className="font-medium text-primary hover:underline">
                Sign in
              </Link>{' '}
              to offer extra backing.
            </p>
          ) : (
            <p className="mb-5 text-sm text-muted-foreground">Players cannot back their own match. Review offers from backers below.</p>
          )
        ) : (
          <EmptyState
            className="mb-5"
            title="Extra backing opens when the match goes live"
            description="Come back once the host starts the match to offer extra backing to every player."
          />
        )}
        <OfferList offers={offers} viewerId={user?.id ?? null} />
      </Panel>
    </div>
  )
}
