'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Radio } from 'lucide-react'
import { goLiveAction } from '@/app/actions/lobby'
import { Button } from '@/components/ui/button'

/** Opens a Go Live lobby and sends the host straight to the setup screen. */
export function GoLiveButton({ notForFame = false, label = 'Go Live' }: { notForFame?: boolean; label?: string }) {
  const router = useRouter()
  const [error, setError] = useState('')
  const [pending, startTransition] = useTransition()

  return (
    <div className="flex flex-col items-start gap-1">
      <Button
        disabled={pending}
        onClick={() => {
          setError('')
          startTransition(async () => {
            const res = await goLiveAction({ notForFame })
            if (res.error || !res.id) setError(res.error ?? 'Could not open the lobby.')
            else router.push(`/matchmaking/lobby/${res.id}`)
          })
        }}
      >
        <Radio className="size-4" aria-hidden="true" /> {pending ? 'Opening...' : label}
      </Button>
      {error ? <p role="alert" className="text-xs text-destructive">{error}</p> : null}
    </div>
  )
}
