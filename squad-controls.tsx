'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Check, Loader2, X } from 'lucide-react'
import { cancelSquadRequestAction, leaveSquadAction, setSquadOpenAction, voteOnRequestAction } from '@/app/actions/phase2'
import type { ActionState } from '@/app/actions/phase1'
import { Button } from '@/components/ui/button'

function useRun() {
  const router = useRouter()
  const [error, setError] = useState<string>()
  const [pending, startTransition] = useTransition()
  const run = (task: () => Promise<ActionState>, after?: () => void) =>
    startTransition(async () => {
      const result = await task()
      setError(result.error)
      if (!result.error) {
        router.refresh()
        after?.()
      }
    })
  return { run, error, pending, router }
}

export function VoteButtons({ squadId, applicantId, applicantName }: { squadId: string; applicantId: string; applicantName: string }) {
  const { run, error, pending } = useRun()
  return (
    <div className="flex flex-col items-end gap-1.5">
      <div className="flex items-center gap-2">
        <Button size="sm" disabled={pending} onClick={() => run(() => voteOnRequestAction(squadId, applicantId, true))} aria-label={`Accept ${applicantName}`}>
          {pending ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Check aria-hidden="true" />}
          Accept
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={pending}
          onClick={() => run(() => voteOnRequestAction(squadId, applicantId, false))}
          aria-label={`Decline ${applicantName}`}
        >
          <X aria-hidden="true" />
          Decline
        </Button>
      </div>
      {error ? (
        <span role="alert" className="text-xs text-destructive">
          {error}
        </span>
      ) : null}
    </div>
  )
}

export function CancelRequestButton({ squadId }: { squadId: string }) {
  const { run, error, pending } = useRun()
  return (
    <div className="flex flex-col items-end gap-1">
      <Button size="sm" variant="outline" disabled={pending} onClick={() => run(() => cancelSquadRequestAction(squadId))}>
        Withdraw request
      </Button>
      {error ? (
        <span role="alert" className="text-xs text-destructive">
          {error}
        </span>
      ) : null}
    </div>
  )
}

export function SquadMemberControls({ squadId, isLeader, open }: { squadId: string; isLeader: boolean; open: boolean }) {
  const { run, error, pending, router } = useRun()
  return (
    <div className="flex flex-col items-end gap-2">
      <div className="flex flex-wrap items-center justify-end gap-2">
        {isLeader ? (
          <Button variant="outline" disabled={pending} onClick={() => run(() => setSquadOpenAction(squadId, !open))}>
            {open ? 'Close recruiting' : 'Open recruiting'}
          </Button>
        ) : null}
        <Button
          variant="destructive"
          disabled={pending}
          onClick={() => {
            if (window.confirm('Leave this squad?')) run(() => leaveSquadAction(squadId), () => router.push('/squads'))
          }}
        >
          Leave squad
        </Button>
      </div>
      {error ? (
        <span role="alert" className="text-sm text-destructive">
          {error}
        </span>
      ) : null}
    </div>
  )
}
