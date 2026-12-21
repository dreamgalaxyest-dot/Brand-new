import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ChevronLeft } from 'lucide-react'
import { EmptyState, Panel } from '@/components/panel'
import { PlayerAvatar } from '@/components/player-avatar'
import { PlatformBadge } from '@/components/squad-card'
import { CancelRequestButton, SquadMemberControls, VoteButtons } from '@/components/squad-controls'
import { SquadRequestForm } from '@/components/squad-request-form'
import { buttonVariants } from '@/components/ui/button'
import { getCategory } from '@/lib/game-catalog'
import { getProfiles } from '@/lib/profiles'
import { getSessionUser } from '@/lib/session'
import { getSquad, listSquadRequests } from '@/lib/squads'
import { cn } from '@/lib/utils'

export const dynamic = 'force-dynamic'

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const squad = await getSquad((await params).id)
  return { title: squad?.name ?? 'Squad' }
}

export default async function SquadPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const squad = await getSquad(id)
  if (!squad) notFound()

  const user = await getSessionUser().catch(() => null)
  const isMember = user ? squad.members.some((m) => m.userId === user.id) : false
  const isLeader = user?.id === squad.leaderId
  const [requests, profiles] = await Promise.all([
    listSquadRequests(squad.id),
    getProfiles(squad.members.map((m) => m.userId)),
  ])
  const pending = requests.filter((r) => r.status === 'pending')
  const myRequest = user ? requests.find((r) => r.userId === user.id) : undefined
  const full = squad.members.length >= squad.maxSize

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6">
      <Link href="/squads" className="flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ChevronLeft className="size-4" aria-hidden="true" />
        All squads
      </Link>

      <header className="flex flex-col justify-between gap-5 rounded-2xl border border-border bg-card p-5 md:flex-row md:items-start md:p-6">
        <div className="flex min-w-0 flex-col gap-3">
          <p className="text-sm text-muted-foreground">{getCategory(squad.category ?? '')?.label ?? 'All categories'}</p>
          <h1 className="text-3xl font-bold text-balance">{squad.name}</h1>
          {squad.description ? <p className="max-w-xl text-pretty text-muted-foreground">{squad.description}</p> : null}
          <p className="text-sm tabular-nums text-muted-foreground">
            {squad.members.length} / {squad.maxSize} players · {squad.open ? 'Recruiting' : 'Not recruiting'}
          </p>
        </div>
        {isMember ? <SquadMemberControls squadId={squad.id} isLeader={isLeader} open={squad.open} /> : null}
      </header>

      <Panel title="Roster" description="Gamertags are per platform. Squads coordinate voice in their own party chat.">
        <ul className="grid gap-2 sm:grid-cols-2">
          {squad.members.map((member) => {
            const profile = profiles.get(member.userId)
            const name = profile?.tag ?? member.userName
            return (
              <li key={member.userId} className="flex items-center gap-3 rounded-lg bg-secondary/50 px-3 py-2.5">
                <PlayerAvatar avatar={profile?.avatar ?? 'nova'} tag={name} className="size-9 rounded-full text-xs" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{name}</p>
                  <p className="truncate text-xs text-muted-foreground">{member.gamertag}</p>
                </div>
                <div className="ml-auto flex items-center gap-2">
                  {member.userId === squad.leaderId ? (
                    <span className="text-[11px] font-semibold tracking-wider text-accent uppercase">Leader</span>
                  ) : null}
                  <PlatformBadge platform={member.platform} />
                </div>
              </li>
            )
          })}
        </ul>
      </Panel>

      {isMember ? (
        <Panel
          title={`Membership requests (${pending.length})`}
          description="Every current member must accept. A single decline rejects the applicant."
        >
          {pending.length === 0 ? (
            <EmptyState title="No pending requests" description="New applicants will appear here." />
          ) : (
            <ul className="flex flex-col gap-3">
              {pending.map((request) => {
                const voted = user ? request.approvals.includes(user.id) : false
                return (
                  <li key={request.userId} className="flex flex-col justify-between gap-3 rounded-lg bg-secondary/50 p-4 sm:flex-row sm:items-center">
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-2 font-medium">
                        {request.userName}
                        <PlatformBadge platform={request.platform} />
                        <span className="text-sm font-normal text-muted-foreground">{request.gamertag}</span>
                      </p>
                      {request.message ? <p className="mt-1 text-sm text-pretty text-muted-foreground">{request.message}</p> : null}
                      <p className="mt-1 text-xs tabular-nums text-muted-foreground">
                        {request.approvals.length} of {squad.members.length} accepted
                      </p>
                    </div>
                    {voted ? (
                      <span className="text-sm font-medium text-success">You accepted</span>
                    ) : (
                      <VoteButtons squadId={squad.id} applicantId={request.userId} applicantName={request.userName} />
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </Panel>
      ) : (
        <Panel title="Join this squad">
          {!user ? (
            <Link href={`/sign-in?next=/squads/${squad.id}`} className={cn(buttonVariants({ size: 'lg' }), 'w-fit px-5')}>
              Sign in to request a spot
            </Link>
          ) : myRequest?.status === 'pending' ? (
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <p className="text-sm text-muted-foreground tabular-nums">
                Your request is pending: {myRequest.approvals.length} of {squad.members.length} members accepted.
              </p>
              <CancelRequestButton squadId={squad.id} />
            </div>
          ) : !squad.open ? (
            <EmptyState title="Not recruiting" description="This squad is closed to new requests." />
          ) : full ? (
            <EmptyState title="Roster full" description="This squad has no open spots." />
          ) : (
            <div className="flex flex-col gap-4">
              {myRequest?.status === 'declined' ? (
                <p role="status" className="text-sm text-destructive">
                  Your previous request was declined. You can apply again.
                </p>
              ) : null}
              <SquadRequestForm squadId={squad.id} />
            </div>
          )}
        </Panel>
      )}
    </div>
  )
}
