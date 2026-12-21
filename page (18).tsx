import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowRight, Users } from 'lucide-react'
import { PageHeader } from '@/components/panel'
import { CATEGORIES } from '@/lib/game-catalog'
import { getCategoryStats } from '@/lib/lounges'

export const metadata: Metadata = { title: 'Lounges' }
export const dynamic = 'force-dynamic'

export default async function LoungesPage() {
  const stats = await getCategoryStats()
  const totalPlayers = Object.values(stats).reduce((sum, s) => sum + s.players, 0)

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-6">
      <PageHeader
        eyebrow="Arena"
        title="Game lounges"
        description="Pick a category to see where the crowd is playing, then join a lounge or host your own for any game and edition."
      />
      <p className="text-sm text-muted-foreground tabular-nums" aria-live="polite">
        {totalPlayers} {totalPlayers === 1 ? 'player' : 'players'} in lounges right now
      </p>
      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {CATEGORIES.map((category) => {
          const { players, lounges } = stats[category.id]
          return (
            <li key={category.id}>
              <Link
                href={`/lounges/${category.id}`}
                className="group flex h-full flex-col gap-4 rounded-2xl border border-border bg-card p-5 transition-colors hover:border-primary/50 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
              >
                <div>
                  <h2 className="text-lg font-semibold">{category.label}</h2>
                  <p className="mt-1 text-sm text-pretty text-muted-foreground">{category.blurb}</p>
                </div>
                <dl className="mt-auto flex items-end justify-between">
                  <div className="flex gap-6">
                    <div>
                      <dt className="text-xs text-muted-foreground">Active players</dt>
                      <dd className="flex items-center gap-1.5 font-display text-2xl font-bold tabular-nums">
                        <Users className="size-4 text-accent" aria-hidden="true" />
                        {players}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">Lounges</dt>
                      <dd className="font-display text-2xl font-bold tabular-nums">{lounges}</dd>
                    </div>
                  </div>
                  <ArrowRight className="size-5 text-muted-foreground transition-transform group-hover:translate-x-1" aria-hidden="true" />
                </dl>
              </Link>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
