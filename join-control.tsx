'use client'

import { useState, useTransition } from 'react'
import Link from 'next/link'
import { Loader2 } from 'lucide-react'
import { joinMatchAction, leaveMatchAction } from '@/app/actions/phase4'
import { Button, buttonVariants } from '@/components/ui/button'
import { cn } from '@/lib/utils'

export function JoinControl({
  matchId,
  signedIn,
  joined,
  isHost,
  full,
  canJoin,
}: {
  matchId: string
  signedIn: boolean
  joined: boolean
  isHost: boolean
  full: boolean
  canJoin: boolean
}) {
  const [error, setError] = useState<string>()
  const [pending, startTransition] = useTransition()

  if (!signedIn) {
    return (
      <Link href={`/sign-in?next=/crowdfund/${matchId}`} className={cn(buttonVariants({ size: 'sm' }), 'px-4')}>
        Sign in to play
      </Link>
    )
  }
  if (isHost) return <span className="text-sm text-muted-foreground">You are hosting and playing</span>
  if (!joined && !canJoin) return null

  const run = (task: () => Promise<{ error?: string }>) =>
    startTransition(async () => {
      setError(undefined)
      const result = await task()
      if (result.error) setError(result.error)
    })

  return (
    <div className="flex flex-col items-start gap-1.5">
      {joined ? (
        <Button size="sm" variant="outline" disabled={pending} onClick={() => run(() => leaveMatchAction(matchId))}>
          {pending ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
          Leave match
        </Button>
      ) : (
        <Button size="sm" disabled={pending || full} onClick={() => run(() => joinMatchAction(matchId))}>
          {pending ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
          {full ? 'Match is full' : 'Join as player'}
        </Button>
      )}
      {error ? (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  )
}
