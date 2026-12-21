'use client'

import { useActionState, useState, useTransition } from 'react'
import { Loader2 } from 'lucide-react'
import {
  cancelSubscriptionAction,
  linkPayoutAction,
  refreshIdentityAction,
  startIdentityAction,
  unlinkPayoutAction,
  type BillingState,
} from '@/app/actions/billing'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

const fieldClass =
  'w-full rounded-lg border border-input bg-secondary/60 px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none'

function useRun() {
  const [pending, start] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const run = (work: () => Promise<{ error?: string } | undefined>) => {
    setError(null)
    start(async () => {
      const result = await work()
      if (result?.error) setError(result.error)
    })
  }
  return { pending, error, run }
}

const ErrorLine = ({ error }: { error: string | null }) =>
  error ? (
    <p role="alert" className="text-sm text-destructive">
      {error}
    </p>
  ) : null

export function CancelButton({ cancelling }: { cancelling: boolean }) {
  const { pending, error, run } = useRun()
  return (
    <div className="flex flex-col gap-2">
      <Button variant="outline" disabled={pending} onClick={() => run(() => cancelSubscriptionAction(!cancelling))} className="self-start px-4">
        {pending ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
        {cancelling ? 'Keep my subscription' : 'Cancel at period end'}
      </Button>
      <ErrorLine error={error} />
    </div>
  )
}

export function PayoutForm({ email }: { email: string | null }) {
  const [state, action, pending] = useActionState<BillingState, FormData>(linkPayoutAction, {})
  const unlink = useRun()
  return (
    <div className="flex flex-col gap-3">
      <form action={action} className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <label className="flex flex-1 flex-col gap-1.5">
          <span className="text-xs font-medium text-muted-foreground">PayPal email (linked to your bank in PayPal)</span>
          <input name="paypalEmail" type="email" required maxLength={254} defaultValue={email ?? ''} autoComplete="email" className={fieldClass} />
        </label>
        <Button type="submit" disabled={pending} className="px-4">
          {pending ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
          {email ? 'Update' : 'Link account'}
        </Button>
      </form>
      <p role="status" className={cn('text-sm', state.error ? 'text-destructive' : 'text-success')}>
        {state.error ?? (state.ok ? 'Payout account saved' : '')}
      </p>
      {email ? (
        <Button variant="outline" disabled={unlink.pending} onClick={() => unlink.run(() => unlinkPayoutAction())} className="self-start px-4">
          Unlink account
        </Button>
      ) : null}
      <ErrorLine error={unlink.error} />
    </div>
  )
}

export function IdentityControls({ status }: { status: 'none' | 'pending' | 'verified' }) {
  const { pending, error, run } = useRun()
  if (status === 'verified') return null
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        <Button
          disabled={pending}
          className="px-4"
          onClick={() =>
            run(async () => {
              const result = await startIdentityAction()
              if ('url' in result) {
                window.open(result.url, '_blank', 'noopener,noreferrer')
                return undefined
              }
              return result
            })
          }
        >
          {pending ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
          {status === 'pending' ? 'Resume verification' : 'Verify identity'}
        </Button>
        {status === 'pending' ? (
          <Button variant="outline" disabled={pending} className="px-4" onClick={() => run(() => refreshIdentityAction())}>
            Check status
          </Button>
        ) : null}
      </div>
      <ErrorLine error={error} />
    </div>
  )
}
