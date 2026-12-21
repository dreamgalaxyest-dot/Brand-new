'use client'

import { useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Loader2 } from 'lucide-react'
import { closeLoungeAction, joinLoungeAction, leaveLoungeAction } from '@/app/actions/phase2'
import type { ActionState } from '@/app/actions/phase1'
import { Button, buttonVariants } from '@/components/ui/button'
import { cn } from '@/lib/utils'

export function LoungeControls({
  loungeId,
  categoryId,
  signedIn,
  isMember,
  canClose,
}: {
  loungeId: string
  categoryId: string
  signedIn: boolean
  isMember: boolean
  canClose: boolean
}) {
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

  if (!signedIn) {
    return (
      <Link href={`/sign-in?next=/lounges/${categoryId}/${loungeId}`} className={cn(buttonVariants({ size: 'lg' }), 'px-5')}>
        Sign in to join
      </Link>
    )
  }

  return (
    <div className="flex flex-col items-end gap-2">
      <div className="flex flex-wrap items-center justify-end gap-2">
        {isMember ? (
          <Button variant="outline" size="lg" disabled={pending} onClick={() => run(() => leaveLoungeAction(loungeId))}>
            {pending ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
            Leave lounge
          </Button>
        ) : (
          <Button size="lg" disabled={pending} onClick={() => run(() => joinLoungeAction(loungeId))} className="px-5">
            {pending ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
            Join lounge
          </Button>
        )}
        {canClose ? (
          <Button
            variant="destructive"
            size="lg"
            disabled={pending}
            onClick={() => {
              if (window.confirm('Close this lounge? It will disappear from the directory.')) {
                run(() => closeLoungeAction(loungeId), () => router.push(`/lounges/${categoryId}`))
              }
            }}
          >
            Close lounge
          </Button>
        ) : null}
      </div>
      {error ? (
        <span role="alert" className="text-sm text-destructive">
          {error}
        </span>
      ) : null}
    </div>
  )
}
