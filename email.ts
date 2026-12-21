import 'server-only'

export type OutgoingEmail = { to: string | string[]; subject: string; text: string }

const RESEND_ENDPOINT = 'https://api.resend.com/emails'

export function isEmailConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY?.trim())
}

export function adminEmails(): string[] {
  return (process.env.ADMIN_EMAILS ?? '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean)
}

/**
 * Best-effort transactional email over Resend's REST API. It never throws: without RESEND_API_KEY the
 * message is skipped (in-app notifications still deliver) and a delivery failure is only logged, so a mail
 * outage can never block a ticket from being filed or answered.
 */
export async function sendEmail({ to, subject, text }: OutgoingEmail): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY?.trim()
  const recipients = (Array.isArray(to) ? to : [to]).map((r) => r.trim()).filter(Boolean)
  if (!apiKey || recipients.length === 0) return false

  const from = process.env.EMAIL_FROM?.trim() || 'Dream Galaxy EST <onboarding@resend.dev>'
  try {
    const res = await fetch(RESEND_ENDPOINT, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to: recipients, subject, text }),
      signal: AbortSignal.timeout(8000),
    })
    if (!res.ok) {
      console.error('[email] provider rejected message', res.status, (await res.text()).slice(0, 200))
      return false
    }
    return true
  } catch (error) {
    console.error('[email] delivery failed', error)
    return false
  }
}
