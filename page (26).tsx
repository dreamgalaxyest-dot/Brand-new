import { ResetPasswordForm } from '@/components/password-reset-forms'

export const metadata = { title: 'Reset password | Dream Galaxy EST', robots: { index: false } }

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string; error?: string }>
}) {
  const { token, error } = await searchParams
  return <ResetPasswordForm token={token} invalid={Boolean(error)} />
}
