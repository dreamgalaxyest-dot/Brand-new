'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { authClient } from '@/lib/auth-client'

const inputClass =
  'h-11 rounded-lg border border-input bg-background px-3 text-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none'
const cardClass = 'flex w-full flex-col gap-5 rounded-2xl border border-border bg-card p-6'

export function ForgotPasswordForm() {
  const [pending, setPending] = useState(false)
  const [sent, setSent] = useState(false)

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const email = String(new FormData(event.currentTarget).get('email') ?? '').trim()
    setPending(true)
    await authClient.requestPasswordReset({ email, redirectTo: '/reset-password' })
    setPending(false)
    // Same message whether or not the account exists, so emails cannot be enumerated.
    setSent(true)
  }

  if (sent) {
    return (
      <div className={cardClass}>
        <h2 className="font-display text-xl font-bold">Check your email</h2>
        <p role="status" className="text-sm text-muted-foreground">
          If an account exists for that address, we sent a link to reset your password. The link expires in 1 hour.
        </p>
        <Link href="/sign-in" className="text-sm font-medium text-accent hover:underline">
          Back to sign in
        </Link>
      </div>
    )
  }

  return (
    <form onSubmit={onSubmit} className={cardClass}>
      <div>
        <h2 className="font-display text-xl font-bold">Reset your password</h2>
        <p className="mt-1 text-sm text-muted-foreground">Enter your account email and we will send you a reset link.</p>
      </div>
      <div className="flex flex-col gap-2">
        <label htmlFor="forgot-email" className="text-sm font-medium">
          Email
        </label>
        <input id="forgot-email" name="email" type="email" required autoComplete="email" className={inputClass} />
      </div>
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? 'Please wait…' : 'Send reset link'}
      </Button>
      <Link href="/sign-in" className="text-center text-sm font-medium text-accent hover:underline">
        Back to sign in
      </Link>
    </form>
  )
}

export function ResetPasswordForm({ token, invalid }: { token?: string; invalid: boolean }) {
  const router = useRouter()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string>()
  const [done, setDone] = useState(false)

  if (!token || invalid) {
    return (
      <div className={cardClass}>
        <h2 className="font-display text-xl font-bold">Link expired or invalid</h2>
        <p role="alert" className="text-sm text-muted-foreground">
          This password reset link is no longer valid. Request a new one to continue.
        </p>
        <Link
          href="/forgot-password"
          className="inline-flex h-11 items-center justify-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
        >
          Request a new link
        </Link>
      </div>
    )
  }

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const password = String(form.get('password') ?? '')
    if (password !== String(form.get('confirm') ?? '')) {
      setError('Passwords do not match.')
      return
    }
    setPending(true)
    setError(undefined)
    const result = await authClient.resetPassword({ newPassword: password, token: token as string })
    setPending(false)
    if (result.error) {
      setError('Could not reset your password. The link may have expired.')
      return
    }
    setDone(true)
    setTimeout(() => router.push('/sign-in'), 1500)
  }

  if (done) {
    return (
      <div className={cardClass}>
        <h2 className="font-display text-xl font-bold">Password updated</h2>
        <p role="status" className="text-sm text-muted-foreground">
          Your password was changed and other devices were signed out. Redirecting to sign in…
        </p>
      </div>
    )
  }

  return (
    <form onSubmit={onSubmit} className={cardClass}>
      <div>
        <h2 className="font-display text-xl font-bold">Choose a new password</h2>
        <p className="mt-1 text-sm text-muted-foreground">Use at least 8 characters.</p>
      </div>
      <div className="flex flex-col gap-2">
        <label htmlFor="reset-password" className="text-sm font-medium">
          New password
        </label>
        <input id="reset-password" name="password" type="password" required minLength={8} autoComplete="new-password" className={inputClass} />
      </div>
      <div className="flex flex-col gap-2">
        <label htmlFor="reset-confirm" className="text-sm font-medium">
          Confirm password
        </label>
        <input id="reset-confirm" name="confirm" type="password" required minLength={8} autoComplete="new-password" className={inputClass} />
      </div>
      {error ? (
        <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      ) : null}
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? 'Please wait…' : 'Update password'}
      </Button>
    </form>
  )
}
