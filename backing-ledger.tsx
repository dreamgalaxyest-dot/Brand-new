import Link from 'next/link'
import { ConfirmReceivedButton, RepayButton } from '@/components/debt-controls'
import { EmptyState } from '@/components/panel'
import type { LedgerEntry } from '@/lib/extra-backing'
import { daysUntil, formatDueDate } from '@/lib/extra-terms'
import { formatDollars } from '@/lib/progression'
import { cn } from '@/lib/utils'

function dueLabel(entry: LedgerEntry) {
  if (!entry.dueAt) return ''
  const days = daysUntil(entry.dueAt)
  if (entry.status === 'paid') return `Repaid · was due ${formatDueDate(entry.dueAt)}`
  if (days < 0) return `Overdue since ${formatDueDate(entry.dueAt)}`
  if (days === 0) return `Due today, ${formatDueDate(entry.dueAt)}`
  return `Due ${formatDueDate(entry.dueAt)} (${days} ${days === 1 ? 'day' : 'days'})`
}

const overdue = (entry: LedgerEntry) => entry.status !== 'paid' && entry.dueAt !== null && daysUntil(entry.dueAt) < 0

function LoanTerms({ entry }: { entry: LedgerEntry }) {
  return (
    <dl className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground">
      <div className="flex gap-1">
        <dt>Principal</dt>
        <dd className="font-medium text-foreground tabular-nums">{formatDollars(entry.principalCents)}</dd>
      </div>
      <div className="flex gap-1">
        <dt>Interest</dt>
        <dd className="font-medium text-foreground tabular-nums">
          {entry.interestPct}% ({formatDollars(entry.interestCents)})
        </dd>
      </div>
      <div className="flex gap-1">
        <dt>Total due</dt>
        <dd className="font-medium text-foreground tabular-nums">{formatDollars(entry.totalDueCents)}</dd>
      </div>
    </dl>
  )
}

/** Repayments the player owes, with the amount and date for every backer. */
export function LoanList({ entries }: { entries: LedgerEntry[] }) {
  if (!entries.length) {
    return <EmptyState title="Nothing to repay" description="Interest-bearing extra backing you accept shows up here with its due date." />
  }
  return (
    <ul className="flex flex-col gap-3">
      {entries.map((entry) => (
        <li
          key={entry.id}
          className={cn(
            'flex flex-wrap items-start justify-between gap-3 rounded-xl border border-border bg-secondary/30 p-4',
            overdue(entry) && 'border-destructive/50 bg-destructive/10',
          )}
        >
          <div className="min-w-0">
            <p className="font-medium">
              You owe {entry.backerName}{' '}
              <span className="font-normal text-muted-foreground">
                for{' '}
                <Link href={`/crowdfund/${entry.matchId}`} className="underline-offset-2 hover:underline">
                  {entry.matchTitle}
                </Link>
              </span>
            </p>
            <p className={cn('mt-0.5 text-sm', overdue(entry) ? 'font-medium text-destructive' : 'text-muted-foreground')}>
              {dueLabel(entry)}
            </p>
            <LoanTerms entry={entry} />
          </div>
          {entry.status === 'open' ? <RepayButton entryId={entry.id} amountLabel={formatDollars(entry.totalDueCents)} /> : null}
          {entry.status === 'claimed' ? (
            <span className="text-sm text-muted-foreground">Waiting for {entry.backerName} to confirm</span>
          ) : null}
          {entry.status === 'paid' ? <span className="text-sm font-medium text-success">Paid</span> : null}
        </li>
      ))}
    </ul>
  )
}

/** Loans other players owe this backer; the backer confirms when the money arrives. */
export function ReceivableList({ entries }: { entries: LedgerEntry[] }) {
  if (!entries.length) {
    return <EmptyState title="No outstanding loans" description="Interest terms you attach to extra backing are tracked here until repaid." />
  }
  return (
    <ul className="flex flex-col gap-3">
      {entries.map((entry) => (
        <li key={entry.id} className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-border bg-secondary/30 p-4">
          <div className="min-w-0">
            <p className="font-medium">
              {entry.playerName} owes you {formatDollars(entry.totalDueCents)}
            </p>
            <p className={cn('mt-0.5 text-sm', overdue(entry) ? 'font-medium text-destructive' : 'text-muted-foreground')}>
              {dueLabel(entry)}
            </p>
            <LoanTerms entry={entry} />
          </div>
          {entry.status !== 'paid' ? (
            <div className="flex flex-col items-end gap-1">
              {entry.status === 'claimed' ? <span className="text-xs text-muted-foreground">Player says they paid</span> : null}
              <ConfirmReceivedButton entryId={entry.id} />
            </div>
          ) : (
            <span className="text-sm font-medium text-success">Paid</span>
          )}
        </li>
      ))}
    </ul>
  )
}

/** "My Backers": everyone who gave this player no-interest extra backing. */
export function SupporterList({ entries }: { entries: LedgerEntry[] }) {
  if (!entries.length) {
    return (
      <EmptyState
        title="No extra backers yet"
        description="When a backer gives you extra backing with no interest, they are listed here so you can back them back."
      />
    )
  }
  const grouped = new Map<string, { name: string; totalCents: number; matches: LedgerEntry[] }>()
  for (const entry of entries) {
    const group = grouped.get(entry.backerId) ?? { name: entry.backerName, totalCents: 0, matches: [] }
    group.totalCents += entry.principalCents
    group.matches.push(entry)
    grouped.set(entry.backerId, group)
  }
  return (
    <ul className="flex flex-col gap-3">
      {[...grouped.entries()].map(([backerId, group]) => (
        <li key={backerId} className="rounded-xl border border-border bg-secondary/30 p-4">
          <div className="flex items-baseline justify-between gap-3">
            <p className="font-medium">{group.name}</p>
            <p className="text-sm text-muted-foreground tabular-nums">{formatDollars(group.totalCents)} given</p>
          </div>
          <ul className="mt-2 flex flex-col gap-1 text-sm text-muted-foreground">
            {group.matches.map((entry) => (
              <li key={entry.id} className="flex justify-between gap-3">
                <Link href={`/crowdfund/${entry.matchId}`} className="truncate underline-offset-2 hover:underline">
                  {entry.matchTitle}
                </Link>
                <span className="shrink-0 tabular-nums">{formatDollars(entry.principalCents)}</span>
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ul>
  )
}
