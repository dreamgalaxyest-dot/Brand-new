import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ChevronLeft } from 'lucide-react'
import { EmptyState, PageHeader, Panel } from '@/components/panel'
import { LoungeCard } from '@/components/lounge-card'
import { LoungeCreateForm } from '@/components/lounge-create-form'
import { buttonVariants } from '@/components/ui/button'
import { getCategory } from '@/lib/game-catalog'
import { listLounges } from '@/lib/lounges'
import { getSessionUser } from '@/lib/session'
import { cn } from '@/lib/utils'

export const dynamic = 'force-dynamic'

export async function generateMetadata({ params }: { params: Promise<{ category: string }> }): Promise<Metadata> {
  const category = getCategory((await params).category)
  return { title: category ? `${category.label} lounges` : 'Lounges' }
}

export default async function CategoryPage({ params }: { params: Promise<{ category: string }> }) {
  const category = getCategory((await params).category)
  if (!category) notFound()

  const [lounges, user] = await Promise.all([listLounges(category.id), getSessionUser().catch(() => null)])
  const players = lounges.reduce((sum, l) => sum + l.playerCount, 0)

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-6">
      <Link href="/lounges" className="flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ChevronLeft className="size-4" aria-hidden="true" />
        All categories
      </Link>
      <PageHeader eyebrow="Lounges" title={category.label} description={category.blurb} />
      <p className="-mt-4 text-sm text-muted-foreground tabular-nums">
        {players} active {players === 1 ? 'player' : 'players'} across {lounges.length} {lounges.length === 1 ? 'lounge' : 'lounges'}
      </p>
      <Panel title="Open lounges">
        {lounges.length === 0 ? (
          <EmptyState title="No lounges here yet" description="Be the first to host one for this category." />
        ) : (
          <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {lounges.map((lounge) => (
              <li key={lounge.id}>
                <LoungeCard lounge={lounge} />
              </li>
            ))}
          </ul>
        )}
      </Panel>
      <Panel title="Host a lounge" description="Tag the exact game, edition and formats players can expect.">
        {user ? (
          <LoungeCreateForm category={category.id} />
        ) : (
          <Link href={`/sign-in?next=/lounges/${category.id}`} className={cn(buttonVariants({ size: 'lg' }), 'w-fit px-5')}>
            Sign in to host a lounge
          </Link>
        )}
      </Panel>
    </div>
  )
}
