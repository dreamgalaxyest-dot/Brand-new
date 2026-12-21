'use client'

import { useState } from 'react'
import { LogOut } from 'lucide-react'
import { authClient } from '@/lib/auth-client'
import { cn } from '@/lib/utils'

export function SignOutButton({ variant = 'full', className }: { variant?: 'full' | 'icon'; className?: string }) {
  const [pending, setPending] = useState(false)

  async function handleSignOut() {
    if (pending) return
    setPending(true)
    try {
      await authClient.signOut()
    } finally {
      // Full navigation clears all client-side state tied to the old session.
      window.location.replace('/sign-in')
    }
  }

  if (variant === 'icon') {
    return (
      <button
        type="button"
        onClick={handleSignOut}
        disabled={pending}
        className={cn(
          'flex size-9 items-center justify-center rounded-lg border border-border hover:bg-muted disabled:opacity-60',
          className,
        )}
      >
        <LogOut className="size-4" aria-hidden="true" />
        <span className="sr-only">{pending ? 'Signing out' : 'Sign out'}</span>
      </button>
    )
  }

  return (
    <button
      type="button"
      onClick={handleSignOut}
      disabled={pending}
      className={cn(
        'flex w-full items-center justify-center gap-2 rounded-lg border border-sidebar-border px-3 py-2 text-sm font-medium text-sidebar-foreground/80 transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:opacity-60',
        className,
      )}
    >
      <LogOut className="size-4" aria-hidden="true" />
      {pending ? 'Signing out…' : 'Sign out'}
    </button>
  )
}
