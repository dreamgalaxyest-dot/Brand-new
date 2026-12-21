'use client'

import Link from 'next/link'
import useSWR from 'swr'
import { AlertTriangle, HandCoins } from 'lucide-react'
import type { ExtraOffer, LedgerEntry } from '@/lib/extra-backing'
import { daysUntil } from '@/lib/extra-terms'
import { formatDollars } from '@/lib/progression'

type Alerts = { pending: ExtraOffer[]; loans: LedgerEntry[]; locked: boolean; overdueCents: number }

const fetcher = (url: string) => fetch(url).then((res) => (res.ok ? res.json() : Promise.reject(new Error('alerts failed'))))

/** Account-wide notices: offers waiting on you, repayments coming due, and the overdue lock. */
export function BackingAlerts() {
  const { data } = useSWR<Alerts>('/api/backing/alerts', fetcher, { refreshInterval: 15000, revalidateOnFocus: true })
  if (!data) return null

  const dueSoon = data.loans.filter((loan) => loan.dueAt && daysUntil(loan.dueAt) >= 0 && daysUntil(loan.dueAt) <= 3 && loan.status === 'open')
  const firstOffer = data.pending[0]

  if (!data.locked && !data.pending.length && !dueSoon.length) return null

  return (
    <div className="mb-6 flex flex-col gap-3" aria-live="polite">
      {data.locked ? (
        <div role="alert" className="flex items-start gap-3 rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden="true" />
          <p className="text-pretty">
            <span className="font-semibold text-destructive">Account locked.</span> You have {formatDollars(data.overdueCents)} in overdue
            repayments. You cannot join or host matches until they are paid.{' '}
            <Link href="/profile#loans" className="font-medium underline underline-offset-2">
              Repay now
            </Link>
          </p>
        </div>
      ) : null}
      {data.pending.length && firstOffer ? (
        <div className="flex items-start gap-3 rounded-xl border border-primary/40 bg-primary/10 p-4 text-sm">
          <HandCoins className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
          <p className="text-pretty">
            <span className="font-semibold">
              {data.pending.length} extra backing {data.pending.length === 1 ? 'offer' : 'offers'}
            </span>{' '}
            waiting for you, starting with {firstOffer.backerName} on {firstOffer.matchTitle}.{' '}
            <Link href={`/crowdfund/${firstOffer.matchId}`} className="font-medium underline underline-offset-2">
              Review terms
            </Link>
          </p>
        </div>
      ) : null}
      {dueSoon.length ? (
        <div className="flex items-start gap-3 rounded-xl border border-border bg-card p-4 text-sm">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden="true" />
          <p className="text-pretty">
            {dueSoon.length} {dueSoon.length === 1 ? 'repayment is' : 'repayments are'} due within 3 days.{' '}
            <Link href="/profile#loans" className="font-medium underline underline-offset-2">
              View repayments
            </Link>
          </p>
        </div>
      ) : null}
    </div>
  )
}
