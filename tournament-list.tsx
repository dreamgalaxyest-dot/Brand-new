import Link from 'next/link'
import { CalendarClock, Trophy, Users } from 'lucide-react'
import { EmptyState, StatusPill } from '@/components/panel'
import { buttonVariants } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import type { TournamentEvent } from '@/lib/data'

function formatStart(iso: string | null) {
  if (!iso) return 'Date to be announced'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return 'Date to be announced'
  return d.toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' }) + ' UTC'
}

export function TournamentList({ items, selectedId }: { items: TournamentEvent[]; selectedId?: string }) {
  if (items.length === 0) {
    return (
      <EmptyState
        icon={Trophy}
        title="No events yet"
        description="Events created by organizers will be listed here with their live brackets."
      />
    )
  }
  return (
    <ul className="flex flex-col gap-3">
      {items.map((t) => (
        <li
          key={t.id}
          className={cn(
            'flex flex-col gap-4 rounded-xl border border-border bg-secondary/40 p-4 sm:flex-row sm:items-center',
            selectedId === t.id && 'border-primary/60',
          )}
        >
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <StatusPill status={t.status} />
              <span className="text-xs text-muted-foreground">{t.game}</span>
            </div>
            <h3 className="mt-2 font-semibold">{t.name}</h3>
            <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
              <span>{t.format}</span>
              <span className="flex items-center gap-1">
                <Users className="size-3.5" aria-hidden="true" />
                Up to {t.maxPlayers}
              </span>
              <span className="flex items-center gap-1">
                <CalendarClock className="size-3.5" aria-hidden="true" />
                {formatStart(t.startsAt)}
              </span>
              <span>Hosted by {t.ownerName || 'organizer'}</span>
            </div>
          </div>
          <div className="flex items-center gap-4 sm:flex-col sm:items-end sm:gap-2">
            {t.prize ? <p className="font-display text-lg font-bold text-gold">{t.prize}</p> : null}
            <Link
              href={`/tournaments?event=${t.id}#bracket`}
              scroll
              className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'px-3')}
            >
              {selectedId === t.id ? 'Viewing' : 'View bracket'}
            </Link>
          </div>
        </li>
      ))}
    </ul>
  )
}
