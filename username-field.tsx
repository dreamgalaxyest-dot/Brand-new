'use client'

import { useEffect, useId, useState } from 'react'
import { checkUsernameAction } from '@/app/actions/phase1'
import { TAG_PATTERN } from '@/lib/tag-pattern'
import { cn } from '@/lib/utils'

const fieldClass =
  'w-full rounded-lg border border-input bg-secondary/60 px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none'

type Status = { kind: 'idle' | 'checking' } | { kind: 'ok' | 'bad'; message: string }

/** Username input with a debounced, real-time availability check against Firestore. */
export function UsernameField({ defaultValue = '', label = 'Username' }: { defaultValue?: string; label?: string }) {
  const id = useId()
  const [value, setValue] = useState(defaultValue)
  const [status, setStatus] = useState<Status>({ kind: 'idle' })

  useEffect(() => {
    const tag = value.trim()
    if (!tag) return
    if (!TAG_PATTERN.test(tag)) return
    let cancelled = false
    const timer = setTimeout(async () => {
      setStatus({ kind: 'checking' })
      const result = await checkUsernameAction(tag)
      if (cancelled) return
      if (result.available) {
        setStatus({ kind: 'ok', message: result.verified ? 'Username is available.' : 'Format looks good.' })
      } else {
        setStatus({ kind: 'bad', message: result.reason ?? 'That username is not available.' })
      }
    }, 350)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [value])

  const invalidFormat = value.trim().length > 0 && !TAG_PATTERN.test(value.trim())
  const message = invalidFormat
    ? { tone: 'bad', text: 'Use 3-20 letters, numbers or underscores.' }
    : status.kind === 'checking'
      ? { tone: 'idle', text: 'Checking availability…' }
      : status.kind === 'ok' || status.kind === 'bad'
        ? { tone: status.kind, text: status.message }
        : null

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-xs font-medium text-muted-foreground">
        {label}
      </label>
      <input
        id={id}
        name="tag"
        value={value}
        onChange={(e) => {
          setValue(e.target.value)
          setStatus({ kind: 'idle' })
        }}
        required
        maxLength={20}
        autoComplete="username"
        aria-describedby={`${id}-status`}
        aria-invalid={message?.tone === 'bad'}
        className={fieldClass}
      />
      <p
        id={`${id}-status`}
        aria-live="polite"
        className={cn(
          'min-h-4 text-xs',
          message?.tone === 'bad' ? 'text-destructive' : message?.tone === 'ok' ? 'text-success' : 'text-muted-foreground',
        )}
      >
        {message?.text}
      </p>
    </div>
  )
}
