'use client'

import { useActionState } from 'react'
import { Check, Loader2 } from 'lucide-react'
import { createMatchAction, type ActionState } from '@/app/actions/phase1'
import { Button } from '@/components/ui/button'
import { MATCH_FORMATS } from '@/lib/progression'

const fieldClass =
  'w-full rounded-lg border border-input bg-secondary/60 px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none'

export function CreateMatchForm() {
  const [state, action, pending] = useActionState<ActionState, FormData>(createMatchAction, {})

  return (
    <form action={action} className="grid gap-4 sm:grid-cols-2">
      <label className="flex flex-col gap-1.5 sm:col-span-2">
        <span className="text-xs font-medium text-muted-foreground">Match title</span>
        <input name="title" required minLength={3} maxLength={80} placeholder="Friday night 1v1 showdown" className={fieldClass} />
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="text-xs font-medium text-muted-foreground">Game and edition</span>
        <input name="game" required maxLength={60} placeholder="NBA 2K27" className={fieldClass} />
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="text-xs font-medium text-muted-foreground">Format</span>
        <select name="format" className={fieldClass}>
          {MATCH_FORMATS.map((f) => (
            <option key={f.id} value={f.id}>
              {f.label}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="text-xs font-medium text-muted-foreground">Start time (UTC)</span>
        <input name="startsAt" type="datetime-local" required className={fieldClass} />
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="text-xs font-medium text-muted-foreground">Twitch or YouTube stream link</span>
        <input name="streamUrl" type="url" placeholder="https://twitch.tv/yourchannel" className={fieldClass} />
      </label>
      <div className="flex items-center justify-end gap-3 sm:col-span-2">
        {state.error ? (
          <span role="alert" className="text-sm text-destructive">
            {state.error}
          </span>
        ) : null}
        {state.ok && !pending ? (
          <span role="status" className="flex items-center gap-1 text-sm text-success">
            <Check className="size-4" aria-hidden="true" />
            Match scheduled
          </span>
        ) : null}
        <Button type="submit" size="lg" disabled={pending} className="px-5">
          {pending ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
          Schedule match
        </Button>
      </div>
    </form>
  )
}
