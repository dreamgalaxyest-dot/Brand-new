'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { setModeAction } from '@/app/actions/phase1'
import { cn } from '@/lib/utils'

const OPTIONS = [
  { id: 'competitor', label: 'Competitor' },
  { id: 'fan', label: 'Fan' },
] as const

export function ModeSwitcher({ mode }: { mode: 'competitor' | 'fan' }) {
  const router = useRouter()
  const [current, setCurrent] = useState(mode)
  const [error, setError] = useState<string>()
  const [pending, startTransition] = useTransition()

  const choose = (next: 'competitor' | 'fan') => {
    if (next === current) return
    const previous = current
    setCurrent(next)
    setError(undefined)
    startTransition(async () => {
      const result = await setModeAction(next)
      if (result.error) {
        setCurrent(previous)
        setError(result.error)
      } else {
        router.refresh()
      }
    })
  }

  return (
    <div className="flex flex-col gap-1.5">
      <div role="radiogroup" aria-label="Player mode" className="inline-flex rounded-lg border border-border bg-secondary/60 p-0.5">
        {OPTIONS.map((o) => (
          <button
            key={o.id}
            type="button"
            role="radio"
            aria-checked={current === o.id}
            disabled={pending}
            onClick={() => choose(o.id)}
            className={cn(
              'rounded-md px-3 py-1.5 text-sm font-medium transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none',
              current === o.id ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {o.label}
          </button>
        ))}
      </div>
      {error ? (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  )
}
