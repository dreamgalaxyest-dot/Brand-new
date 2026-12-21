import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { ResultReviewCard } from '@/components/admin/result-review-card'
import { EmptyState, PageHeader } from '@/components/panel'
import { listResultsForReview } from '@/lib/lobby'
import { getStaffRoles } from '@/lib/roles'
import { getSessionUser } from '@/lib/session'
import { cn } from '@/lib/utils'

export const metadata: Metadata = { title: 'Match results' }
export const dynamic = 'force-dynamic'

const TABS = ['submitted', 'verified', 'rejected'] as const

export default async function AdminResultsPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const user = await getSessionUser()
  if (!user) redirect('/sign-in?next=/admin/results')
  const roles = await getStaffRoles(user)
  if (!roles.includes('super') && !roles.includes('moderation')) {
    return (
      <div className="mx-auto max-w-2xl">
        <EmptyState title="Staff access required" description="Ask a super admin to grant your account the moderation role." />
      </div>
    )
  }
  const { status } = await searchParams
  const tab = TABS.find((t) => t === status) ?? 'submitted'
  const items = await listResultsForReview(tab).catch(() => [])

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6">
      <PageHeader eyebrow="Admin" title="Match results" description="Review results submitted by players, then verify or reject them." />
      <nav className="flex gap-2" aria-label="Result status">
        {TABS.map((t) => (
          <Link
            key={t}
            href={`/admin/results?status=${t}`}
            className={cn(
              'rounded-full border border-border px-3 py-1.5 text-xs font-medium capitalize text-muted-foreground hover:text-foreground',
              tab === t && 'border-primary/50 bg-primary/15 text-foreground',
            )}
          >
            {t === 'submitted' ? 'Pending review' : t}
          </Link>
        ))}
      </nav>
      {items.length ? (
        <ul className="flex flex-col gap-4">
          {items.map((item) => (
            <ResultReviewCard key={item.match.id} item={item} reviewable={tab === 'submitted'} />
          ))}
        </ul>
      ) : (
        <EmptyState title="Nothing here" description="No results in this state." />
      )}
    </div>
  )
}
