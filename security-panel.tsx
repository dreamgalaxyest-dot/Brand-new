'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { QRCodeSVG } from 'qrcode.react'
import { BadgeCheck, Loader2, ShieldCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { authClient, useSession } from '@/lib/auth-client'

const inputClass =
  'h-10 rounded-lg border border-input bg-background px-3 text-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none'

export type IdentityView = { verified: boolean; last4: string | null }

export function SecurityPanel({ identity }: { identity: IdentityView }) {
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <TwoFactorSection />
      <IdentitySection identity={identity} />
    </div>
  )
}

function Alert({ children }: { children: React.ReactNode }) {
  return (
    <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
      {children}
    </p>
  )
}

function TwoFactorSection() {
  const { data, refetch } = useSession()
  const enabled = Boolean((data?.user as { twoFactorEnabled?: boolean } | undefined)?.twoFactorEnabled)
  const [step, setStep] = useState<'idle' | 'password' | 'scan' | 'disable'>('idle')
  const [uri, setUri] = useState('')
  const [backupCodes, setBackupCodes] = useState<string[]>([])
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')

  const secret = uri ? new URL(uri).searchParams.get('secret') : null

  async function onPassword(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const password = String(new FormData(event.currentTarget).get('password') ?? '')
    setPending(true)
    setError('')
    const result = step === 'disable' ? await authClient.twoFactor.disable({ password }) : await authClient.twoFactor.enable({ password })
    setPending(false)
    if (result.error || !result.data) {
      setError('That password is not correct.')
      return
    }
    if (step === 'disable') {
      setStep('idle')
      await refetch()
      return
    }
    const payload = result.data as { totpURI: string; backupCodes: string[] }
    setUri(payload.totpURI)
    setBackupCodes(payload.backupCodes)
    setStep('scan')
  }

  async function onVerify(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const code = String(new FormData(event.currentTarget).get('code') ?? '').replace(/\s/g, '')
    setPending(true)
    setError('')
    const result = await authClient.twoFactor.verifyTotp({ code })
    setPending(false)
    if (result.error) {
      setError('That code is not valid. Check your authenticator app and try again.')
      return
    }
    setStep('idle')
    setUri('')
    await refetch()
  }

  return (
    <section className="flex flex-col gap-4 rounded-xl border border-border bg-background/40 p-5" aria-labelledby="two-factor-heading">
      <div className="flex items-start gap-3">
        <ShieldCheck className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden="true" />
        <div>
          <h3 id="two-factor-heading" className="font-display font-semibold">
            Two-factor authentication
          </h3>
          <p className="text-sm text-muted-foreground">
            {enabled
              ? 'On. You will be asked for a code from your authenticator app each time you sign in.'
              : 'Add a second step at sign-in using an authenticator app such as Google Authenticator or 1Password.'}
          </p>
        </div>
      </div>

      {step === 'idle' ? (
        <div>
          <Button
            variant={enabled ? 'outline' : 'default'}
            size="sm"
            onClick={() => {
              setError('')
              setStep(enabled ? 'disable' : 'password')
            }}
          >
            {enabled ? 'Turn off 2FA' : 'Set up 2FA'}
          </Button>
        </div>
      ) : null}

      {step === 'password' || step === 'disable' ? (
        <form onSubmit={onPassword} className="flex flex-col gap-3">
          <label htmlFor="twofa-password" className="text-sm font-medium">
            Confirm your password
          </label>
          <input id="twofa-password" name="password" type="password" required autoComplete="current-password" className={inputClass} />
          {error ? <Alert>{error}</Alert> : null}
          <div className="flex gap-2">
            <Button type="submit" size="sm" disabled={pending}>
              {pending ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
              Continue
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={() => setStep('idle')}>
              Cancel
            </Button>
          </div>
        </form>
      ) : null}

      {step === 'scan' ? (
        <form onSubmit={onVerify} className="flex flex-col gap-4">
          <p className="text-sm">Scan this QR code with your authenticator app, then enter the 6-digit code it shows.</p>
          <div className="flex flex-wrap items-center gap-4">
            <div className="rounded-lg bg-white p-3">
              <QRCodeSVG value={uri} size={140} title="Authenticator setup QR code" />
            </div>
            {secret ? (
              <div className="min-w-0 text-xs text-muted-foreground">
                Cannot scan? Enter this key manually:
                <p className="mt-1 font-mono text-sm break-all text-foreground">{secret}</p>
              </div>
            ) : null}
          </div>
          <div>
            <p className="text-sm font-medium">Backup codes</p>
            <p className="text-xs text-muted-foreground">Save these now. Each works once if you lose your phone.</p>
            <ul className="mt-2 grid grid-cols-2 gap-1 rounded-lg border border-border bg-card p-3 font-mono text-xs">
              {backupCodes.map((code) => (
                <li key={code}>{code}</li>
              ))}
            </ul>
          </div>
          <div className="flex flex-col gap-2">
            <label htmlFor="twofa-code" className="text-sm font-medium">
              Authentication code
            </label>
            <input id="twofa-code" name="code" required inputMode="numeric" autoComplete="one-time-code" className={inputClass} />
          </div>
          {error ? <Alert>{error}</Alert> : null}
          <div className="flex gap-2">
            <Button type="submit" size="sm" disabled={pending}>
              {pending ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
              Verify and turn on
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={() => setStep('idle')}>
              Cancel
            </Button>
          </div>
        </form>
      ) : null}
    </section>
  )
}

export function IdentitySection({ identity }: { identity: IdentityView }) {
  const router = useRouter()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [shown, setShown] = useState(false)

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const ssn = String(new FormData(form).get('ssn') ?? '')
    setPending(true)
    setError('')
    const response = await fetch('/api/user/identity', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ssn }),
    })
    setPending(false)
    form.reset()
    if (!response.ok) {
      const body = (await response.json().catch(() => ({}))) as { error?: string }
      setError(body.error ?? 'Verification failed. Please try again.')
      return
    }
    router.refresh()
  }

  return (
    <section className="flex flex-col gap-4 rounded-xl border border-border bg-background/40 p-5" aria-labelledby="identity-heading">
      <div className="flex items-start gap-3">
        <BadgeCheck className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden="true" />
        <div>
          <h3 id="identity-heading" className="font-display font-semibold">
            Identity verification
          </h3>
          <p className="text-sm text-muted-foreground">
            One Social Security Number can verify one account. This keeps duplicate accounts off the platform.
          </p>
        </div>
      </div>

      {identity.verified ? (
        <p className="flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-2 text-sm">
          <span className="font-medium">Verified</span>
          <span className="font-mono text-muted-foreground">***-**-{identity.last4}</span>
        </p>
      ) : (
        <form onSubmit={onSubmit} className="flex flex-col gap-3" autoComplete="off">
          <label htmlFor="ssn-input" className="text-sm font-medium">
            Social Security Number
          </label>
          <div className="flex gap-2">
            <input
              id="ssn-input"
              name="ssn"
              type={shown ? 'text' : 'password'}
              required
              inputMode="numeric"
              autoComplete="off"
              spellCheck={false}
              maxLength={11}
              placeholder="123-45-6789"
              className={`${inputClass} flex-1`}
            />
            <Button type="button" variant="outline" size="sm" onClick={() => setShown((v) => !v)} aria-pressed={shown}>
              {shown ? 'Hide' : 'Show'}
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            We store only a one-way encrypted fingerprint and the last four digits. The full number is never saved or shown again.
          </p>
          {error ? <Alert>{error}</Alert> : null}
          <div>
            <Button type="submit" size="sm" disabled={pending}>
              {pending ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
              Verify identity
            </Button>
          </div>
        </form>
      )}
    </section>
  )
}
