import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { EmptyState, PageHeader, Panel } from '@/components/panel'
import { NewsEditor } from '@/components/news-editor'
import { listAllNews } from '@/lib/news'
import { hasStaffRole } from '@/lib/roles'
import { getSessionUser } from '@/lib/session'

export const metadata: Metadata = { title: 'News editor' }

export default async function AdminNewsPage() {
  const user = await getSessionUser()
  if (!user) redirect('/sign-in?next=/admin/news')
  if (!(await hasStaffRole(user, 'news'))) {
    return (
      <div className="mx-auto max-w-2xl">
        <EmptyState
          title="News editor access required"
          description="Ask a super admin to grant your account the news role."
        />
      </div>
    )
  }
  const posts = await listAllNews()

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6">
      <PageHeader eyebrow="Admin" title="News editor" description="Drafts stay private until you tick Published." />
      <Panel title="New post">
        <NewsEditor />
      </Panel>
      {posts.map((post) => (
        <Panel key={post.id} title={post.title} description={post.published ? 'Published' : 'Draft'}>
          <NewsEditor post={post} />
        </Panel>
      ))}
    </div>
  )
}
