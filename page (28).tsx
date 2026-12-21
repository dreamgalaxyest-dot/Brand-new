import { redirect } from 'next/navigation'
import { AuthForm } from '@/components/auth-form'
import { safeNextPath } from '@/lib/safe-redirect'
import { getSessionUser } from '@/lib/session'

export const metadata = { title: 'Sign in | Dream Galaxy EST' }

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = safeNextPath((await searchParams).next)
  if (await getSessionUser()) redirect(next)
  return <AuthForm mode="sign-in" next={next} />
}
