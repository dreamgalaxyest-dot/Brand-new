'use client'

import { useState } from 'react'
import { Clock, Flame, Users } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ProgressBar } from '@/components/panel'
import { cn } from '@/lib/utils'
import type { Campaign } from '@/lib/data'

const presets = [5, 10, 25, 50]

export function CrowdfundCard({ campaign, compact = false }: { campaign: Campaign; compact?: boolean }) {
  const [raised, setRaised] = useState(campaign.raised)
  const [backers, setBackers] = useState(campaign.backers)
  const [amount, setAmount] = useState(10)
  const [pledged, setPledged] = useState(false)

  const pct = Math.min(100, Math.round((raised / campaign.goal) * 100))
  const funded = raised >= campaign.goal

  const pledge = () => {
    if (!Number.isInteger(amount) || amount < 1 || amount > 1000) return
    setRaised((r) => r + amount)
    setBackers((b) => b + 1)
    setPledged(true)
  }

  return (
    <article className="flex flex-col rounded-2xl border border-border bg-card p-5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-muted-foreground">{campaign.game}</span>
        {campaign.daysLeft <= 3 ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-gold/15 px-2 py-0.5 text-[11px] font-semibold text-gold">
            <Flame className="size-3" aria-hidden="true" />
            Ending soon
          </span>
        ) : null}
      </div>
      <h3 className="mt-2 text-lg leading-snug font-semibold text-balance">{campaign.title}</h3>
      <p className="mt-1 text-xs text-muted-foreground">Hosted by {campaign.host}</p>
      {!compact ? <p className="mt-3 text-sm text-pretty text-muted-foreground">{campaign.description}</p> : null}

      <div className="mt-4 rounded-lg border border-gold/20 bg-gold/5 px-3 py-2 text-xs">
        <span className="font-semibold text-gold">On the line: </span>
        <span className="text-foreground/90">{campaign.stakes}</span>
      </div>

      <div className="mt-5">
        <div className="mb-2 flex items-baseline justify-between">
          <p className="font-display text-xl font-bold tabular-nums">
            ${raised.toLocaleString()}
            <span className="ml-1 text-sm font-medium text-muted-foreground">of ${campaign.goal.toLocaleString()}</span>
          </p>
          <span className={cn('font-display text-sm font-semibold', funded ? 'text-success' : 'text-accent')}>
            {pct}%
          </span>
        </div>
        <ProgressBar value={raised} max={campaign.goal} />
        <div className="mt-3 flex gap-4 text-xs text-muted-foreground">
          <span className="flex items-center gap-1">
            <Users className="size-3.5" aria-hidden="true" />
            {backers} backers
          </span>
          <span className="flex items-center gap-1">
            <Clock className="size-3.5" aria-hidden="true" />
            {campaign.daysLeft} days left
          </span>
        </div>
      </div>

      {!compact ? (
        <div className="mt-5 flex flex-col gap-3 border-t border-border pt-5">
          {pledged ? (
            <p role="status" className="text-sm text-success">
              Thanks for backing! Your ${amount} pledge is counted.
            </p>
          ) : (
            <>
              <div className="flex gap-2" role="group" aria-label="Pledge amount">
                {presets.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setAmount(p)}
                    aria-pressed={amount === p}
                    className={cn(
                      'h-8 flex-1 rounded-lg border text-sm font-medium transition-colors',
                      amount === p ? 'border-primary bg-primary/15 text-foreground' : 'border-border text-muted-foreground hover:bg-muted',
                    )}
                  >
                    ${p}
                  </button>
                ))}
              </div>
              <Button size="lg" onClick={pledge} className="w-full">
                Back with ${amount}
              </Button>
            </>
          )}
        </div>
      ) : null}
    </article>
  )
}
