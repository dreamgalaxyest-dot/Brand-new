'use client'

import { useActionState, useState, useTransition } from 'react'
import { Loader2 } from 'lucide-react'
import {
  clearFeaturedAction,
  closeLoungeAdminAction,
  createPayoutAction,
  featureMatchAction,
  reviewPayoutAction,
  runPayoutsAction,
  setMatchStatusAdminAction,
  setStaffAction,
  type AdminState,
} from '@/app/actions/admin'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

const fieldClass =
  'w-full rounded-lg border border-input bg-secondary/60 px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none'

function useAdminRun() {
  const [pending, start] = useTransition()
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null)
  const run = (work: () => Promise<AdminState>) => {
    setMessage(null)
    start(async () => {
      const result = await work()
      if (result.error) setMessage({ text: result.error, error: true })
      else if (result.message) setMessage({ text: result.message, error: false })
    })
  }
  return { pending, message, run }
}

function Message({ message }: { message: { text: string; error: boolean } | null }) {
  if (!message) return null
  return (
    <p role={message.error ? 'alert' : 'status'} className={cn('text-xs', message.error ? 'text-destructive' : 'text-success')}>
      {message.text}
    </p>
  )
}

export function ActionButton({
  label,
  work,
  variant = 'outline',
}: {
  label: string
  work: () => Promise<AdminState>
  variant?: 'outline' | 'default' | 'destructive'
}) {
  const { pending, message, run } = useAdminRun()
  return (
    <div className="flex flex-col items-start gap-1">
      <Button size="sm" variant={variant} disabled={pending} onClick={() => run(work)} className="px-3">
        {pending ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
        {label}
      </Button>
      <Message message={message} />
    </div>
  )
}

export const FeatureButton = ({ matchId }: { matchId: string }) => (
  <ActionButton label="Feature" variant="default" work={() => featureMatchAction(matchId)} />
)
export const ClearFeaturedButton = () => <ActionButton label="Remove from broadcast" work={() => clearFeaturedAction()} />
export const CloseLoungeButton = ({ id }: { id: string }) => (
  <ActionButton label="Close lounge" variant="destructive" work={() => closeLoungeAdminAction(id)} />
)
export const PayoutReviewButton = ({ id, to, label }: { id: string; to: 'approved' | 'failed' | 'sent'; label: string }) => (
  <ActionButton label={label} variant={to === 'approved' ? 'default' : 'outline'} work={() => reviewPayoutAction(id, to)} />
)
export const RunPayoutsButton = () => <ActionButton label="Run payouts now" variant="default" work={() => runPayoutsAction()} />

const STATUS_OPTIONS = [
  { value: 'crowdfunding', label: 'Crowdfunding' },
  { value: 'funded', label: 'Ready to start' },
  { value: 'live', label: 'Live' },
  { value: 'complete', label: 'Completed' },
]

export function MatchStatusControl({ matchId, status }: { matchId: string; status: string }) {
  const { pending, message, run } = useAdminRun()
  return (
    <div className="flex flex-col gap-1">
      <label className="flex items-center gap-2">
        <span className="sr-only">Match status</span>
        <select
          defaultValue={status}
          disabled={pending}
          onChange={(e) => run(() => setMatchStatusAdminAction(matchId, e.target.value))}
          className={cn(fieldClass, 'w-auto py-1.5')}
        >
          {STATUS_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </label>
      <Message message={message} />
    </div>
  )
}

function FormResult({ state }: { state: AdminState }) {
  if (!state.error && !state.ok) return null
  return (
    <p role="status" className={cn('text-sm', state.error ? 'text-destructive' : 'text-success')}>
      {state.error ?? state.message ?? 'Saved'}
    </p>
  )
}

export function StaffForm({ roles }: { roles: readonly string[] }) {
  const [state, action, pending] = useActionState<AdminState, FormData>(setStaffAction, {})
  return (
    <form action={action} className="flex flex-col gap-4">
      <label className="flex flex-col gap-1.5">
        <span className="text-xs font-medium text-muted-foreground">Account email</span>
        <input name="email" type="email" required maxLength={254} className={fieldClass} />
      </label>
      <fieldset className="flex flex-wrap gap-4">
        <legend className="mb-1.5 text-xs font-medium text-muted-foreground">Roles (none selected removes access)</legend>
        {roles.map((role) => (
          <label key={role} className="flex items-center gap-2 text-sm capitalize">
            <input type="checkbox" name="roles" value={role} className="size-4 accent-primary" />
            {role}
          </label>
        ))}
      </fieldset>
      <div className="flex items-center justify-between gap-3">
        <FormResult state={state} />
        <Button type="submit" disabled={pending} className="px-4">
          {pending ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
          Save roles
        </Button>
      </div>
    </form>
  )
}

export function PayoutCreateForm() {
  const [state, action, pending] = useActionState<AdminState, FormData>(createPayoutAction, {})
  return (
    <form action={action} className="grid gap-3 sm:grid-cols-3">
      <label className="flex flex-col gap-1.5">
        <span className="text-xs font-medium text-muted-foreground">Username</span>
        <input name="tag" required maxLength={20} className={fieldClass} />
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="text-xs font-medium text-muted-foreground">Amount (USD)</span>
        <input name="amount" type="number" required min="1" max="5000" step="0.01" inputMode="decimal" className={fieldClass} />
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="text-xs font-medium text-muted-foreground">Note (optional)</span>
        <input name="note" maxLength={140} className={fieldClass} />
      </label>
      <div className="flex items-center justify-between gap-3 sm:col-span-3">
        <FormResult state={state} />
        <Button type="submit" disabled={pending} className="px-4">
          {pending ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
          Queue payout
        </Button>
      </div>
    </form>
  )
}
