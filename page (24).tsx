import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { OnboardingForm } from '@/components/onboarding-form'
import { IdentitySection } from '@/components/security-panel'
import { getIdentityStatus } from '@/lib/identity'
import { getOrCreateProfile } from '@/lib/profiles'
import { getSessionUser } from '@/lib/session'

export const metadata: Metadata = { title: 'Finish setup' }

export default async function OnboardingPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const [{ next }, user] = await Promise.all([searchParams, getSessionUser()])
  if (!user) redirect('/sign-in')
  const [profile, identity] = await Promise.all([getOrCreateProfile(user), getIdentityStatus(user.id)])
  const safeNext = next && next.startsWith('/') && !next.startsWith('//') ? next : '/'

  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-6 py-6">
      <div>
        <p className="text-xs font-semibold tracking-widest text-accent uppercase">Welcome</p>
        <h1 className="mt-1 text-3xl font-bold text-balance">Set up your player profile</h1>
        <p className="mt-2 text-pretty text-muted-foreground">Pick a unique username, tell us where you play from, and choose your mode.</p>
      </div>
      <OnboardingForm next={safeNext} defaultTag={profile.tag} />
      <IdentitySection identity={{ verified: identity.verified, last4: identity.last4 }} />
    </div>
  )
}
