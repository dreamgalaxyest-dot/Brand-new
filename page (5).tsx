import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { PayoutCreateForm, PayoutReviewButton, RunPayoutsButton } from '@/components/admin-controls'
import { EmptyState, PageHeader, Panel } from '@/components/panel'
import { isPayPalConfigured, listPayouts } from '@/lib/payouts'
import { hasStaffRole } from '@/lib/roles'
import { getSessionUser } from '@/lib/session'

export const metadata: Metadata = { title: 'Payouts' }
export const dynamic = 'force-dynamic'

const money = (cents: number) => `$${(cents / 100).toFixed(2)}`

export default async function AdminPayoutsPage() {
  const user = await getSessionUser()
  if (!user) redirect('/sign-in?next=/admin/payouts')
  if (!(await hasStaffRole(user, 'super'))) {
    return (
      <div className="mx-auto max-w-2xl">
        <EmptyState title="Super admin access required" description="Only super admins can manage payouts." />
      </div>
    )
  }
  const payouts = await listPayouts().catch(() => [])
  const paypal = isPayPalConfigured()

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6">
      <PageHeader
        eyebrow="Admin"
        title="Payouts"
        description="Approved payouts are sent every Friday. Players without a linked PayPal account or verified identity are held."
      />
      <Panel title="Queue a payout">
        <PayoutCreateForm />
      </Panel>
      <Panel
        title="Payout queue"
        description={paypal ? 'PayPal is connected.' : 'PayPal credentials are not set, so approved payouts will wait.'}
      >
        <div className="flex flex-col gap-4">
          {payouts.length ? (
            <ul className="flex flex-col divide-y divide-border">
              {payouts.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <span className="flex flex-col">
                    <span className="font-semibold">
                      {p.userTag} · {money(p.amountCents)}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      <span className="capitalize">{p.status}</span>
                      {p.note ? ` · ${p.note}` : ''}
                      {p.error ? ` · ${p.error}` : ''}
                    </span>
                  </span>
                  <span className="flex flex-wrap gap-2">
                    {p.status === 'pending' ? (
                      <>
                        <PayoutReviewButton id={p.id} to="approved" label="Approve" />
                        <PayoutReviewButton id={p.id} to="failed" label="Reject" />
                      </>
                    ) : null}
                    {p.status === 'approved' ? <PayoutReviewButton id={p.id} to="failed" label="Cancel" /> : null}
                    {p.status === 'processing' ? (
                      <>
                        <PayoutReviewButton id={p.id} to="sent" label="Mark sent" />
                        <PayoutReviewButton id={p.id} to="approved" label="Re-queue" />
                      </>
                    ) : null}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">No payouts queued.</p>
          )}
          <RunPayoutsButton />
        </div>
      </Panel>
    </div>
  )
}
