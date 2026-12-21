'use client'

import { useActionState, useId } from 'react'
import { Link2, Loader2, Unlink } from 'lucide-react'
import { linkAccount, unlinkAccount, type LinkActionState } from '@/app/actions/linked-accounts'
import { Button } from '@/components/ui/button'
import type { LinkedAccountView } from '@/lib/linked-accounts'
import type { PlatformConfig } from '@/lib/platforms'
import { cn } from '@/lib/utils'

const initialState: LinkActionState = {}

const statusStyles: Record<string, { label: string; className: string }> = {
  pending: { label: 'Verifying', className: 'border-gold/30 bg-gold/10 text-gold' },
  active: { label: 'Synced', className: 'border-success/30 bg-success/10 text-success' },
  verified: { label: 'Synced', className: 'border-success/30 bg-success/10 text-success' },
  error: { label: 'Sync error', className: 'border-destructive/30 bg-destructive/10 text-destructive' },
}

function formatSynced(iso: string | null) {
  if (!iso) return 'Not synced yet'
  return `Last synced ${new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso))}`
}

export function LinkedAccountRow({
  platform,
  account,
}: {
  platform: PlatformConfig
  account: LinkedAccountView | null
}) {
  return (
    <div className="flex flex-col gap-4 p-4 md:flex-row md:items-center md:gap-6">
      <div className="flex min-w-0 items-center gap-3 md:w-64 md:shrink-0">
        <PlatformMark platform={platform} avatarUrl={account?.avatarUrl ?? null} />
        <div className="min-w-0">
          <h3 className="text-sm font-semibold">{platform.name}</h3>
          <p className="truncate text-xs text-muted-foreground">
            {account ? formatSynced(account.lastSyncedAt) : 'Not connected'}
          </p>
        </div>
      </div>
      <div className="min-w-0 flex-1">
        {account ? <LinkedState platform={platform} account={account} /> : <LinkForm platform={platform} />}
      </div>
    </div>
  )
}

function PlatformMark({ platform, avatarUrl }: { platform: PlatformConfig; avatarUrl: string | null }) {
  if (avatarUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={avatarUrl} alt="" className="size-10 shrink-0 rounded-lg border border-border object-cover" />
    )
  }
  return (
    <span
      aria-hidden="true"
      className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-border bg-secondary font-display text-sm font-bold tracking-wider text-accent"
    >
      {platform.mark}
    </span>
  )
}

function LinkedState({ platform, account }: { platform: PlatformConfig; account: LinkedAccountView }) {
  const [state, action, pending] = useActionState(unlinkAccount, initialState)
  const status = statusStyles[account.status ?? 'pending'] ?? statusStyles.pending

  return (
    <form action={action} className="flex flex-wrap items-center justify-between gap-3">
      <input type="hidden" name="platform" value={platform.id} />
      <div className="flex min-w-0 flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="truncate font-display text-base font-semibold">{account.gamertag}</span>
          <span
            className={cn(
              'inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold tracking-wider uppercase',
              status.className,
            )}
          >
            {status.label}
          </span>
        </div>
        {account.status === 'error' && account.lastError ? (
          <p className="text-xs text-destructive">{account.lastError}</p>
        ) : null}
        {state.error ? (
          <p role="alert" className="text-xs text-destructive">
            {state.error}
          </p>
        ) : null}
      </div>
      <Button type="submit" variant="ghost" size="sm" disabled={pending} aria-label={`Unlink ${platform.name}`}>
        {pending ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Unlink aria-hidden="true" />}
        Unlink
      </Button>
    </form>
  )
}

function LinkForm({ platform }: { platform: PlatformConfig }) {
  const [state, action, pending] = useActionState(linkAccount, initialState)
  const inputId = useId()
  const hintId = `${inputId}-hint`
  const errorId = `${inputId}-error`

  return (
    <form action={action} className="flex flex-col gap-1.5">
      <input type="hidden" name="platform" value={platform.id} />
      <label htmlFor={inputId} className="text-xs font-medium text-muted-foreground">
        {platform.idLabel}
      </label>
      <div className="flex gap-2">
        <input
          id={inputId}
          name="gamertag"
          required
          autoComplete="off"
          spellCheck={false}
          maxLength={platform.maxLength}
          placeholder={platform.placeholder}
          aria-describedby={state.error ? `${errorId} ${hintId}` : hintId}
          aria-invalid={state.error ? true : undefined}
          className="min-w-0 flex-1 rounded-lg border border-input bg-secondary/60 px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none aria-invalid:border-destructive"
        />
        <Button type="submit" size="lg" className="px-4" disabled={pending}>
          {pending ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Link2 aria-hidden="true" />}
          Link
        </Button>
      </div>
      {state.error ? (
        <p id={errorId} role="alert" className="text-xs text-destructive">
          {state.error}
        </p>
      ) : null}
      <p id={hintId} className="text-xs text-muted-foreground">
        {platform.hint}
      </p>
    </form>
  )
}
