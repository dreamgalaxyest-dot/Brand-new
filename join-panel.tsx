'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Eye, Lock, Radio } from 'lucide-react'
import { Button, buttonVariants } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import type { PeerRole } from '@/lib/live/types'

const ROLES: { id: PeerRole; title: string; detail: string; icon: typeof Radio }[] = [
  { id: 'competitor', title: 'Broadcast', detail: 'Share your screen and webcam as a competitor.', icon: Radio },
  { id: 'spectator', title: 'Watch', detail: 'Join as a spectator and watch both players live.', icon: Eye },
]

export function JoinPanel({
  defaultName,
  signedIn,
  signInHref,
  joining,
  error,
  onJoin,
}: {
  defaultName: string
  signedIn: boolean
  signInHref: string
  joining: boolean
  error?: string
  onJoin: (role: PeerRole, name: string) => void
}) {
  const [role, setRole] = useState<PeerRole>('spectator')
  const [name, setName] = useState(defaultName)
  const needsSignIn = role === 'competitor' && !signedIn

  return (
    <form
      className="mx-auto flex w-full max-w-xl flex-col gap-6 rounded-2xl border border-border bg-card p-6"
      onSubmit={(e) => {
        e.preventDefault()
        onJoin(role, name.trim())
      }}
    >
      <fieldset className="flex flex-col gap-3">
        <legend className="mb-3 text-base font-semibold">How are you joining?</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {ROLES.map((r) => (
            <label
              key={r.id}
              className={cn(
                'flex cursor-pointer flex-col gap-2 rounded-xl border-2 p-4 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring',
                role === r.id ? 'border-primary bg-primary/10' : 'border-border hover:border-muted-foreground/40',
              )}
            >
              <input
                type="radio"
                name="role"
                value={r.id}
                checked={role === r.id}
                onChange={() => setRole(r.id)}
                className="sr-only"
              />
              <r.icon className={cn('size-5', role === r.id ? 'text-primary' : 'text-muted-foreground')} aria-hidden="true" />
              <span className="flex items-center gap-2 font-semibold">
                {r.title}
                {r.id === 'competitor' && !signedIn ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
                    <Lock className="size-3" aria-hidden="true" />
                    Sign-in required
                  </span>
                ) : null}
              </span>
              <span className="text-sm leading-relaxed text-muted-foreground">{r.detail}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="flex flex-col gap-2">
        <label htmlFor="display-name" className="text-sm font-medium">
          Display name
        </label>
        <input
          id="display-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
          maxLength={32}
          autoComplete="nickname"
          className="h-11 rounded-lg border border-input bg-background px-3 text-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        />
      </div>

      {error ? (
        <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      ) : null}

      {needsSignIn ? (
        <div className="flex flex-col gap-3">
          <p className="text-sm leading-relaxed text-muted-foreground">
            Competitors must be signed in so viewers know the broadcast really comes from the player.
          </p>
          <Link href={signInHref} className={buttonVariants({ size: 'lg' })}>
            Sign in to go live
          </Link>
        </div>
      ) : (
        <Button type="submit" size="lg" disabled={joining || !name.trim()}>
          {joining ? 'Joining…' : role === 'competitor' ? 'Enter the studio' : 'Start watching'}
        </Button>
      )}
    </form>
  )
}
