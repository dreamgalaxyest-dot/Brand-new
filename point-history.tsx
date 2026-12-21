import { Coins } from 'lucide-react'
import { EmptyState } from '@/components/panel'
import { cn } from '@/lib/utils'
import type { PointEvent } from '@/lib/points'

export function PointHistory({ events }: { events: PointEvent[] }) {
  if (events.length === 0) {
    return (
      <EmptyState
        icon={Coins}
        title="No points yet"
        description="Win a verified match for Skill Rating or back a match for Backer Rating."
      />
    )
  }
  return (
    <ul className="flex flex-col gap-2">
      {events.map((e) => (
        <li key={e.id} className="flex items-center gap-3 rounded-lg bg-secondary/50 px-3 py-2.5 text-sm">
          <span
            className={cn(
              'w-9 rounded-md py-1 text-center font-display text-[11px] font-bold',
              e.type === 'sr' ? 'bg-primary/15 text-primary' : 'bg-accent/15 text-accent',
            )}
          >
            {e.type.toUpperCase()}
          </span>
          <p className="min-w-0 flex-1 truncate">{e.label}</p>
          <span className="font-display font-semibold text-success tabular-nums">
            +{Number.isInteger(e.points) ? e.points : e.points.toFixed(1)}
          </span>
        </li>
      ))}
    </ul>
  )
}
