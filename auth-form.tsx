'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { LoginThemePlayer } from '@/components/login-theme-player'
import { Button } from '@/components/ui/button'
import { authClient } from '@/lib/auth-client'

type Mode = 'sign-in' | 'sign-up'

const inputClass =
  'h-11 rounded-lg border border-input bg-background px-3 text-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none'

export function AuthForm({ mode, next }: { mode: Mode; next: string }) {
  const router = useRouter()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string>()
  const [authenticated, setAuthenticated] = useState(false)
  const [needsCode, setNeedsCode] = useState(false)
  const [useBackup, setUseBackup] = useState(false)
  const isSignUp = mode === 'sign-up'
  const otherHref = `/${isSignUp ? 'sign-in' : 'sign-up'}?next=${encodeURIComponent(next)}`

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const email = String(form.get('email') ?? '').trim()
    const password = String(form.get('password') ?? '')
    const name = String(form.get('name') ?? '').trim()

    setPending(true)
    setError(undefined)
    const result = isSignUp
      ? await authClient.signUp.email({ email, password, name })
      : await authClient.signIn.email({ email, password })
    setPending(false)

    if (result.error) {
      setError(isSignUp ? 'Could not create your account. Check your details and try again.' : 'Invalid email or password.')
      return
    }
    if (!isSignUp && (result.data as { twoFactorRedirect?: boolean } | null)?.twoFactorRedirect) {
      setNeedsCode(true)
      return
    }
    finish()
  }

  function finish() {
    setAuthenticated(true)
    router.push(isSignUp ? `/onboarding?next=${encodeURIComponent(next)}` : next)
    router.refresh()
  }

  async function onVerify(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const code = String(new FormData(event.currentTarget).get('code') ?? '').replace(/\s/g, '')
    setPending(true)
    setError(undefined)
    const result = useBackup
      ? await authClient.twoFactor.verifyBackupCode({ code })
      : await authClient.twoFactor.verifyTotp({ code, trustDevice: false })
    setPending(false)
    if (result.error) {
      setError('That code is not valid. Try again.')
      return
    }
    finish()
  }

  if (needsCode) {
    return (
      <form onSubmit={onVerify} className="flex w-full flex-col gap-5 rounded-2xl border border-border bg-card p-6">
        <div>
          <h2 className="font-display text-xl font-bold">Two-factor verification</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {useBackup ? 'Enter one of your unused backup codes.' : 'Enter the 6-digit code from your authenticator app.'}
          </p>
        </div>
        <div className="flex flex-col gap-2">
          <label htmlFor="auth-code" className="text-sm font-medium">
            {useBackup ? 'Backup code' : 'Authentication code'}
          </label>
          <input
            id="auth-code"
            name="code"
            required
            autoFocus
            autoComplete="one-time-code"
            inputMode={useBackup ? 'text' : 'numeric'}
            className={inputClass}
          />
        </div>
        {error ? (
          <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {error}
          </p>
        ) : null}
        <Button type="submit" size="lg" disabled={pending}>
          {pending ? 'Verifying…' : 'Verify and sign in'}
        </Button>
        <button
          type="button"
          onClick={() => {
            setUseBackup((v) => !v)
            setError(undefined)
          }}
          className="text-center text-sm font-medium text-accent hover:underline"
        >
          {useBackup ? 'Use authenticator app instead' : 'Use a backup code instead'}
        </button>
      </form>
    )
  }

  return (
    <>
    {authenticated ? null : <LoginThemePlayer />}
    <form onSubmit={onSubmit} className="flex w-full flex-col gap-5 rounded-2xl border border-border bg-card p-6">
      {isSignUp ? (
        <div className="flex flex-col gap-2">
          <label htmlFor="auth-name" className="text-sm font-medium">
            Gamer tag
          </label>
          <input id="auth-name" name="name" required maxLength={32} autoComplete="nickname" className={inputClass} />
        </div>
      ) : null}
      <div className="flex flex-col gap-2">
        <label htmlFor="auth-email" className="text-sm font-medium">
          Email
        </label>
        <input id="auth-email" name="email" type="email" required autoComplete="email" className={inputClass} />
      </div>
      <div className="flex flex-col gap-2">
        <label htmlFor="auth-password" className="text-sm font-medium">
          Password
        </label>
        <input
          id="auth-password"
          name="password"
          type="password"
          required
          minLength={8}
          autoComplete={isSignUp ? 'new-password' : 'current-password'}
        className={inputClass}
      />
      {!isSignUp ? (
        <Link href="/forgot-password" className="self-end text-sm font-medium text-accent hover:underline">
          Forgot password?
        </Link>
      ) : null}
    </div>

    {error ? (
        <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      ) : null}

      <Button type="submit" size="lg" disabled={pending}>
        {pending ? 'Please wait…' : isSignUp ? 'Create account' : 'Sign in'}
      </Button>

      <p className="text-center text-sm text-muted-foreground">
        {isSignUp ? 'Already have an account? ' : 'New to Dream Galaxy? '}
        <Link href={otherHref} className="font-medium text-accent hover:underline">
          {isSignUp ? 'Sign in' : 'Create an account'}
        </Link>
      </p>
    </form>
    </>
  )
}
