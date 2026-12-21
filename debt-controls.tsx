'use client'

import { useState, useTransition } from 'react'
import { Loader2 } from 'lucide-react'
import { confirmRepaymentAction, repayLoanAction } from '@/app/actions/phase4'
import { Button } from '@/components/ui/button'

function useLedgerAction(run: (id: string) => Promise<{ error?: string }>, entryId: string) {
  const [error, setError] = useState<string>()
  const [pending, startTransition] = useTransition()
  const trigger = () =>
    startTransition(async () => {
      setError(undefined)
      const result = await run(entryId)
      if (result.error) setError(result.error)
    })
  return { error, pending, trigger }
}

export function RepayButton({ entryId, amountLabel }: { entryId: string; amountLabel: string }) {
  const { error, pending, trigger } = useLedgerAction(repayLoanAction, entryId)
  return (
    <div className="flex flex-col items-end gap-1">
      <Button size="sm" disabled={pending} onClick={trigger}>
        {pending ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
        Repay {amountLabel}
      </Button>
      {error ? (
        <p role="alert" className="max-w-xs text-right text-xs text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  )
}

export function ConfirmReceivedButton({ entryId }: { entryId: string }) {
  const { error, pending, trigger } = useLedgerAction(confirmRepaymentAction, entryId)
  return (
    <div className="flex flex-col items-end gap-1">
      <Button size="sm" variant="outline" disabled={pending} onClick={trigger}>
        {pending ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
        Confirm received
      </Button>
      {error ? (
        <p role="alert" className="max-w-xs text-right text-xs text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  )
}
