import { redirect } from 'next/navigation'
import { AuthForm } from '@/components/auth-form'
import { safeNextPath } from '@/lib/safe-redirect'
import { getSessionUser } from '@/lib/session'

export const metadata = { title: 'Create account | Dream Galaxy EST' }

export default async function SignUpPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = safeNextPath((await searchParams).next)
  if (await getSessionUser()) redirect(next)
  return <AuthForm mode="sign-up" next={next} />
}
