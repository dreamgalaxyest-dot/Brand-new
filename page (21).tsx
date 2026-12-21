import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ChevronLeft } from 'lucide-react'
import { EmptyState, Panel } from '@/components/panel'
import { EditionBadge, FormatBadges } from '@/components/lounge-card'
import { LoungeControls } from '@/components/lounge-controls'
import { PlayerAvatar } from '@/components/player-avatar'
import { buttonVariants } from '@/components/ui/button'
import { getCategory } from '@/lib/game-catalog'
import { getLounge, getLoungeMembers } from '@/lib/lounges'
import { getProfiles } from '@/lib/profiles'
import { hasStaffRole } from '@/lib/roles'
import { getSessionUser } from '@/lib/session'
import { cn } from '@/lib/utils'

export const dynamic = 'force-dynamic'

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const lounge = await getLounge((await params).id)
  return { title: lounge?.name ?? 'Lounge' }
}

export default async function LoungePage({ params }: { params: Promise<{ category: string; id: string }> }) {
  const { category: categoryId, id } = await params
  const lounge = await getLounge(id)
  const category = getCategory(categoryId)
  if (!lounge || !category || lounge.category !== category.id || lounge.status !== 'open') notFound()

  const [user, members] = await Promise.all([getSessionUser().catch(() => null), getLoungeMembers(lounge.id)])
  const profiles = await getProfiles(members.map((m) => m.userId))
  const isMember = user ? members.some((m) => m.userId === user.id) : false
  const canClose = user ? user.id === lounge.hostId || (await hasStaffRole(user, 'moderation')) : false
  const matchParams = new URLSearchParams({ game: `${lounge.edition}`, format: lounge.formats[0] ?? '1v1' })

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6">
      <Link href={`/lounges/${category.id}`} className="flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ChevronLeft className="size-4" aria-hidden="true" />
        {category.label}
      </Link>

      <header className="flex flex-col justify-between gap-5 rounded-2xl border border-border bg-card p-5 md:flex-row md:items-start md:p-6">
        <div className="flex min-w-0 flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <EditionBadge>{lounge.edition}</EditionBadge>
            <span className="text-sm text-muted-foreground">{lounge.gameTitle}</span>
          </div>
          <h1 className="text-3xl font-bold text-balance">{lounge.name}</h1>
          {lounge.description ? <p className="max-w-xl text-pretty text-muted-foreground">{lounge.description}</p> : null}
          <FormatBadges formats={lounge.formats} />
          <p className="text-sm text-muted-foreground">Hosted by {lounge.hostName}</p>
        </div>
        <LoungeControls
          loungeId={lounge.id}
          categoryId={category.id}
          signedIn={user !== null}
          isMember={isMember}
          canClose={canClose}
        />
      </header>

      <Panel
        title={`In this lounge (${lounge.playerCount})`}
        action={
          <Link href={`/crowdfund?${matchParams.toString()}`} className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'shrink-0')}>
            Schedule a match
          </Link>
        }
      >
        {members.length === 0 ? (
          <EmptyState title="Nobody is inside" description="Join to be the first player here." />
        ) : (
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {members.map((member) => {
              const profile = profiles.get(member.userId)
              const name = profile?.tag ?? member.userName
              return (
                <li key={member.userId} className="flex items-center gap-3 rounded-lg bg-secondary/50 px-3 py-2.5">
                  <PlayerAvatar avatar={profile?.avatar ?? 'nova'} tag={name} className="size-9 rounded-full text-xs" />
                  <span className="truncate text-sm font-medium">{name}</span>
                  {member.userId === lounge.hostId ? <span className="ml-auto text-[11px] font-semibold tracking-wider text-accent uppercase">Host</span> : null}
                </li>
              )
            })}
          </ul>
        )}
      </Panel>
    </div>
  )
}
