'use client'

import { useActionState, useEffect, useRef } from 'react'
import { submitTicketAction, type SupportState } from '@/app/actions/support'
import { Button } from '@/components/ui/button'

const field =
  'w-full rounded-lg border border-input bg-secondary/60 px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none'

export function SupportForm({ categories }: { categories: { id: string; label: string }[] }) {
  const [state, action, pending] = useActionState<SupportState, FormData>(submitTicketAction, {})
  const formRef = useRef<HTMLFormElement>(null)

  useEffect(() => {
    if (state.ok) formRef.current?.reset()
  }, [state])

  return (
    <form ref={formRef} action={action} className="flex flex-col gap-4">
      <label className="flex flex-col gap-1.5 text-sm font-medium">
        Issue category
        <select name="category" required defaultValue="" className={field}>
          <option value="" disabled>
            Choose a category
          </option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1.5 text-sm font-medium">
        Subject
        <input name="subject" required minLength={3} maxLength={120} className={field} placeholder="Short summary" />
      </label>
      <label className="flex flex-col gap-1.5 text-sm font-medium">
        Message
        <textarea
          name="message"
          required
          minLength={10}
          maxLength={3000}
          rows={6}
          className={field}
          placeholder="What happened, and what did you expect? Include match links or usernames if relevant."
        />
      </label>
      <div className="flex items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? 'Sending...' : 'Submit ticket'}
        </Button>
        <p role="status" className="text-sm">
          {state.error ? <span className="text-destructive">{state.error}</span> : null}
          {state.ok ? <span className="text-success">Ticket submitted. We will reply here and in your notifications.</span> : null}
        </p>
      </div>
    </form>
  )
}
