import type { Metadata } from 'next'
import Link from 'next/link'
import { PageHeader, Panel } from '@/components/panel'
import { NewsList } from '@/components/news-list'
import { buttonVariants } from '@/components/ui/button'
import { listPublishedNews } from '@/lib/news'
import { hasStaffRole } from '@/lib/roles'
import { getSessionUser } from '@/lib/session'
import { cn } from '@/lib/utils'

export const metadata: Metadata = { title: 'News & Updates' }

export default async function NewsPage() {
  const [items, user] = await Promise.all([listPublishedNews(), getSessionUser()])
  const canEdit = await hasStaffRole(user, 'news')

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6">
      <PageHeader
        eyebrow="Platform"
        title="News & updates"
        description="Patch notes, event announcements, and everything new on Dream Galaxy EST."
      />
      {canEdit ? (
        <Link href="/admin/news" className={cn(buttonVariants({ variant: 'outline' }), 'self-start px-4')}>
          Open news editor
        </Link>
      ) : null}
      <Panel>
        <NewsList items={items} detailed />
      </Panel>
    </div>
  )
}
