import Link from 'next/link'
import { Users } from 'lucide-react'
import { MATCH_FORMATS } from '@/lib/progression'
import type { Lounge } from '@/lib/lounges'

export function EditionBadge({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center rounded-md border border-primary/30 bg-primary/10 px-2 py-0.5 text-[11px] font-semibold tracking-wide text-primary">
      {children}
    </span>
  )
}

export function FormatBadges({ formats }: { formats: string[] }) {
  return (
    <ul className="flex flex-wrap gap-1.5">
      {formats.map((id) => (
        <li key={id} className="rounded-md bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
          {MATCH_FORMATS.find((f) => f.id === id)?.label ?? id}
        </li>
      ))}
    </ul>
  )
}

export function LoungeCard({ lounge }: { lounge: Lounge }) {
  return (
    <Link
      href={`/lounges/${lounge.category}/${lounge.id}`}
      className="flex flex-col gap-3 rounded-xl border border-border bg-secondary/30 p-4 transition-colors hover:border-primary/50 hover:bg-secondary/60 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-semibold text-balance">{lounge.name}</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            {lounge.gameTitle} · hosted by {lounge.hostName}
          </p>
        </div>
        <EditionBadge>{lounge.edition}</EditionBadge>
      </div>
      <FormatBadges formats={lounge.formats} />
      <p className="flex items-center gap-1.5 text-sm tabular-nums text-muted-foreground">
        <Users className="size-4" aria-hidden="true" />
        {lounge.playerCount} {lounge.playerCount === 1 ? 'player' : 'players'} inside
      </p>
    </Link>
  )
}
