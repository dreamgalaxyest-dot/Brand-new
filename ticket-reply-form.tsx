'use client'

import { useActionState } from 'react'
import { resolveTicketAction, type SupportState } from '@/app/actions/support'
import { Button } from '@/components/ui/button'

export function TicketReplyForm({ ticketId }: { ticketId: string }) {
  const [state, action, pending] = useActionState<SupportState, FormData>(resolveTicketAction.bind(null, ticketId), {})
  return (
    <form action={action} className="mt-3 flex flex-col gap-2">
      <label className="sr-only" htmlFor={`reply-${ticketId}`}>
        Reply
      </label>
      <textarea
        id={`reply-${ticketId}`}
        name="reply"
        required
        rows={3}
        maxLength={2000}
        placeholder="Write a reply and resolve the ticket"
        className="w-full rounded-lg border border-input bg-secondary/60 px-3 py-2 text-sm focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
      />
      <div className="flex items-center gap-3">
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? 'Saving...' : 'Reply and resolve'}
        </Button>
        {state.error ? (
          <p role="alert" className="text-xs text-destructive">
            {state.error}
          </p>
        ) : null}
      </div>
    </form>
  )
}
