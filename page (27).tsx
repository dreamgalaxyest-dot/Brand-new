import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { AutoRefresh } from '@/components/auto-refresh'
import { LoanList, ReceivableList, SupporterList } from '@/components/backing-ledger'
import { OfferList } from '@/components/extra-offer-list'
import { listLoansOwed, listLoansReceivable, listOffersAwaiting, listSupporters } from '@/lib/extra-backing'
import { ConnectedAccounts } from '@/components/connected-accounts'
import { ModeSwitcher } from '@/components/mode-switcher'
import { PlayerAvatar } from '@/components/player-avatar'
import { EmptyState, PageHeader, Panel } from '@/components/panel'
import { ProfileEditor } from '@/components/profile-editor'
import { SecurityPanel } from '@/components/security-panel'
import { getIdentityStatus } from '@/lib/identity'
import { DailyProgressTracker, PointsBreakdown } from '@/components/daily-progress'
import { PointHistory } from '@/components/point-history'
import { MatchHistory, RankProgress } from '@/components/rank-widgets'
import { getDailyProgress, listPointEvents } from '@/lib/points'
import { RankBadge } from '@/components/rank-badge'
import { rankTiers } from '@/lib/data'
import { getRecentMatches } from '@/lib/stats'
import { getViewer } from '@/lib/viewer'
import { cn } from '@/lib/utils'

export const metadata: Metadata = { title: 'Profile' }

export default async function ProfilePage() {
  const viewer = await getViewer()
  if (!viewer) redirect('/sign-in')
  const [recentMatches, daily, pointEvents, awaiting, owed, receivable, supporters, identity] = await Promise.all([
    getRecentMatches(viewer.userId),
    getDailyProgress(viewer.userId),
    listPointEvents(viewer.userId, 8),
    listOffersAwaiting(viewer.userId).catch(() => []),
    listLoansOwed(viewer.userId).catch(() => []),
    listLoansReceivable(viewer.userId).catch(() => []),
    listSupporters(viewer.userId).catch(() => []),
    getIdentityStatus(viewer.userId),
  ])

  const stats = [
    { label: 'Wins', value: viewer.wins },
    { label: 'Losses', value: viewer.losses },
    { label: 'Matches', value: viewer.matchesPlayed },
    { label: 'Global', value: viewer.position ? `#${viewer.position}` : '—' },
  ]

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-6">
      <PageHeader eyebrow="Account" title="Profile" description="Manage your identity and track your climb through the ranks." />

      <section className="flex flex-col gap-5 rounded-2xl border border-border bg-card p-6 md:flex-row md:items-center">
        <PlayerAvatar avatar={viewer.avatar} tag={viewer.tag} className="size-20 rounded-2xl text-2xl" />
        <div className="flex-1">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-2xl font-bold">{viewer.tag}</h2>
            <RankBadge tier={viewer.tier} />
            <ModeSwitcher mode={viewer.mode} />
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {[viewer.displayName, viewer.region, viewer.mainGame].filter(Boolean).join(' · ')}
          </p>
          {viewer.bio ? <p className="mt-2 max-w-xl text-sm text-pretty">{viewer.bio}</p> : null}
        </div>
        <dl className="grid grid-cols-4 gap-4">
          {stats.map((s) => (
            <div key={s.label}>
              <dt className="text-xs text-muted-foreground">{s.label}</dt>
              <dd className="font-display text-xl font-bold tabular-nums">{s.value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <div className="grid gap-6 xl:grid-cols-3">
        <Panel title="Rank tracking" className="xl:col-span-2">
          <RankProgress rating={viewer.totalPoints} tier={viewer.tier} position={viewer.position} />
          <div className="mt-6">
            <PointsBreakdown sr={viewer.srPoints} br={viewer.brPoints} total={viewer.totalPoints} />
          </div>
          <ol className="mt-6 flex flex-wrap gap-2" aria-label="Rank tiers">
            {rankTiers.map((t) => {
              const reached = viewer.totalPoints >= t.min
              return (
                <li
                  key={t.tier}
                  className={cn(
                    'flex flex-col rounded-lg border px-3 py-2 text-xs',
                    t.tier === viewer.tier ? 'border-primary bg-primary/10' : 'border-border',
                    !reached && 'opacity-50',
                  )}
                >
                  <span className="font-display font-semibold">{t.tier}</span>
                  <span className="text-muted-foreground tabular-nums">{t.min}+</span>
                </li>
              )
            })}
          </ol>
        </Panel>
        <div className="flex flex-col gap-6">
          <Panel title="Daily backing">
            <DailyProgressTracker progress={daily} mode={viewer.mode} />
          </Panel>
          <Panel title="Point history">
            <PointHistory events={pointEvents} />
          </Panel>
          <Panel title="Match history">
            <MatchHistory matches={recentMatches} />
          </Panel>
        </div>
      </div>

      <AutoRefresh />
      <div id="loans" className="grid scroll-mt-24 gap-6 xl:grid-cols-2">
        <Panel title="Extra backing offers" description="Every player on a match must accept an offer for it to take effect.">
          {awaiting.length ? (
            <OfferList offers={awaiting} viewerId={viewer.userId} showMatch />
          ) : (
            <EmptyState title="No offers waiting" description="Offers from backers on your live matches appear here." />
          )}
        </Panel>
        <Panel title="Repayments you owe" description="Pay on time to keep your account unlocked.">
          <LoanList entries={owed} />
        </Panel>
        <Panel title="Owed to you" description="Confirm each repayment once the money arrives.">
          <ReceivableList entries={receivable} />
        </Panel>
        <Panel title="My backers" description="People who gave you extra backing with no interest.">
          <SupporterList entries={supporters} />
        </Panel>
      </div>

      <Panel
        title="Connected accounts"
        description="Link your gamertags so we can verify your identity and track stats across platforms."
      >
        <ConnectedAccounts />
      </Panel>

      <Panel title="Account security" description="Protect your account and verify you are one player with one account.">
        <SecurityPanel identity={{ verified: identity.verified, last4: identity.last4 }} />
      </Panel>

      <Panel title="Edit profile" description="Changes appear on your public player card.">
        <ProfileEditor
          profile={{
            tag: viewer.tag,
            displayName: viewer.displayName,
            region: viewer.region,
            mainGame: viewer.mainGame,
            bio: viewer.bio,
            city: viewer.city,
            state: viewer.state,
            twitch: viewer.twitch,
            youtube: viewer.youtube,
            avatar: viewer.avatar,
          }}
        />
      </Panel>
    </div>
  )
}
