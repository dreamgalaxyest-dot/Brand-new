import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { TicketReplyForm } from '@/components/admin/ticket-reply-form'
import { EmptyState, PageHeader } from '@/components/panel'
import { hasStaffRole } from '@/lib/roles'
import { getSessionUser } from '@/lib/session'
import { listAllTickets, SUPPORT_CATEGORIES } from '@/lib/support'
import { cn } from '@/lib/utils'

export const metadata: Metadata = { title: 'Support tickets' }
export const dynamic = 'force-dynamic'

export default async function AdminSupportPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const user = await getSessionUser()
  if (!user) redirect('/sign-in?next=/admin/support')
  if (!(await hasStaffRole(user, 'moderation'))) {
    return (
      <div className="mx-auto max-w-2xl">
        <EmptyState title="Staff access required" description="Ask a super admin to grant your account the moderation role." />
      </div>
    )
  }
  const { status } = await searchParams
  const tab = status === 'resolved' ? 'resolved' : 'open'
  const tickets = await listAllTickets(tab).catch(() => [])

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6">
      <PageHeader eyebrow="Admin" title="Support tickets" description="Reply to player tickets and mark them resolved." />
      <nav className="flex gap-2" aria-label="Ticket status">
        {(['open', 'resolved'] as const).map((t) => (
          <Link
            key={t}
            href={`/admin/support?status=${t}`}
            className={cn(
              'rounded-full border border-border px-3 py-1.5 text-xs font-medium capitalize text-muted-foreground hover:text-foreground',
              tab === t && 'border-primary/50 bg-primary/15 text-foreground',
            )}
          >
            {t}
          </Link>
        ))}
      </nav>
      {tickets.length ? (
        <ul className="flex flex-col gap-4">
          {tickets.map((t) => (
            <li key={t.id} className="rounded-2xl border border-border bg-card p-5">
              <p className="font-medium">{t.subject}</p>
              <p className="mt-1 text-xs text-muted-foreground">
                {t.userName} ({t.email}) · {SUPPORT_CATEGORIES.find((c) => c.id === t.category)?.label ?? t.category}
              </p>
              <p className="mt-3 text-sm whitespace-pre-wrap">{t.message}</p>
              {t.reply ? <p className="mt-3 rounded-lg bg-secondary/60 p-3 text-sm whitespace-pre-wrap">{t.reply}</p> : <TicketReplyForm ticketId={t.id} />}
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState title="Nothing here" description="No tickets in this state." />
      )}
    </div>
  )
}
