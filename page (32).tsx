import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { SupportForm } from '@/components/support-form'
import { EmptyState, PageHeader, Panel } from '@/components/panel'
import { getSessionUser } from '@/lib/session'
import { listUserTickets, SUPPORT_CATEGORIES } from '@/lib/support'
import { cn } from '@/lib/utils'

export const metadata: Metadata = { title: 'Support' }
export const dynamic = 'force-dynamic'

export default async function SupportPage() {
  const user = await getSessionUser()
  if (!user) redirect('/sign-in?next=/support')
  const tickets = await listUserTickets(user.id).catch(() => [])
  const label = (id: string) => SUPPORT_CATEGORIES.find((c) => c.id === id)?.label ?? id

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6">
      <PageHeader
        eyebrow="Help"
        title="Support"
        description="Stuck? Send us a ticket. Many answers are also in the step-by-step How To guide."
      />
      <p className="text-sm text-muted-foreground">
        Looking for instructions? Read the{' '}
        <Link href="/help" className="text-accent underline">
          How To guide
        </Link>
        .
      </p>
      <Panel title="New ticket" description="Pick the category closest to your issue.">
        <SupportForm categories={SUPPORT_CATEGORIES.map((c) => ({ id: c.id, label: c.label }))} />
      </Panel>
      <Panel title="Your tickets">
        {tickets.length ? (
          <ul className="flex flex-col gap-3">
            {tickets.map((t) => (
              <li key={t.id} className="rounded-xl border border-border p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-medium">{t.subject}</p>
                  <span
                    className={cn(
                      'rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize',
                      t.status === 'resolved' ? 'border-success/50 text-success' : 'border-border text-muted-foreground',
                    )}
                  >
                    {t.status}
                  </span>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">{label(t.category)}</p>
                <p className="mt-2 text-sm whitespace-pre-wrap">{t.message}</p>
                {t.reply ? (
                  <p className="mt-3 rounded-lg bg-secondary/60 p-3 text-sm whitespace-pre-wrap">
                    <span className="font-medium">Support: </span>
                    {t.reply}
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState title="No tickets yet" description="Tickets you submit will appear here with our reply." />
        )}
      </Panel>
    </div>
  )
}
