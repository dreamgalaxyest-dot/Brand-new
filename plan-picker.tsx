'use client'

import { useCallback, useMemo, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { EmbeddedCheckout, EmbeddedCheckoutProvider } from '@stripe/react-stripe-js'
import { loadStripe } from '@stripe/stripe-js'
import { Loader2 } from 'lucide-react'
import { finishCheckoutAction, startCheckoutAction } from '@/app/actions/billing'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

const stripePromise = loadStripe(process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY ?? '')

const OPTIONS = [
  { id: 'monthly', label: 'Monthly', price: '$30', unit: '/ month', note: 'Cancel any time' },
  { id: 'yearly', label: 'Yearly', price: '$100', unit: '/ year', note: 'Save $260 versus monthly' },
] as const

type Session = { clientSecret: string; sessionId: string }

export function PlanPicker({ freeMonthActive }: { freeMonthActive: boolean }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [session, setSession] = useState<Session | null>(null)
  const [done, setDone] = useState(false)

  const choose = (plan: string) => {
    setError(null)
    if (!process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY?.startsWith('pk_live_')) {
      setError('Live payments are not set up yet: NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY must be your live key (pk_live_...).')
      return
    }
    start(async () => {
      const result = await startCheckoutAction(plan)
      if ('error' in result) setError(result.error)
      else setSession(result)
    })
  }

  const sessionId = session?.sessionId
  const clientSecret = session?.clientSecret
  const finish = useCallback(
    async (id: string) => {
      setDone(true)
      const result = await finishCheckoutAction(id)
      if (result.error) setError(result.error)
      setSession(null)
      router.refresh()
    },
    [router],
  )
  // Stripe forbids changing onComplete after mount, so the options object must stay stable per session.
  const checkoutOptions = useMemo(
    () => (clientSecret && sessionId ? { clientSecret, onComplete: () => void finish(sessionId) } : null),
    [clientSecret, sessionId, finish],
  )

  if (done && !error) {
    return (
      <p role="status" className="text-sm text-muted-foreground">
        Checking your card and activating your plan…
      </p>
    )
  }

  if (session && checkoutOptions) {
    return (
      <div className="flex flex-col gap-3">
        <div className="rounded-xl bg-white p-2">
          <EmbeddedCheckoutProvider stripe={stripePromise} options={checkoutOptions}>
            <EmbeddedCheckout />
          </EmbeddedCheckoutProvider>
        </div>
        <Button variant="outline" onClick={() => setSession(null)} className="self-start px-4">
          Choose a different plan
        </Button>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        {OPTIONS.map((o) => (
          <div key={o.id} className={cn('flex flex-col gap-4 rounded-xl border border-border bg-secondary/40 p-5', o.id === 'yearly' && 'border-primary/50')}>
            <div>
              <p className="text-sm font-semibold text-muted-foreground">{o.label}</p>
              <p className="mt-1 font-display text-3xl font-bold tabular-nums">
                {o.price} <span className="text-sm font-medium text-muted-foreground">{o.unit}</span>
              </p>
              <p className="mt-1 text-xs text-muted-foreground">{o.note}</p>
            </div>
            <Button onClick={() => choose(o.id)} disabled={pending} className="px-4">
              {pending ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
              {freeMonthActive ? 'Subscribe, first charge after free month' : 'Subscribe'}
            </Button>
          </div>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">Visa debit and prepaid cards only. Credit cards are declined automatically.</p>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  )
}
