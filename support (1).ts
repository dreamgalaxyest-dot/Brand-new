import 'server-only'
import { firestore, isFirebaseConfigured } from '@/lib/firebase'
import { logAudit } from '@/lib/audit'
import { adminEmails, sendEmail } from '@/lib/email'
import { createNotifications } from '@/lib/notifications'
import { HttpError, type SessionUser } from '@/lib/session'

export const SUPPORT_CATEGORIES = [
  { id: 'account', label: 'Account and login' },
  { id: 'security', label: 'Security, 2FA and identity verification' },
  { id: 'matchmaking', label: 'Matchmaking and lobbies' },
  { id: 'match-result', label: 'Match result dispute' },
  { id: 'billing', label: 'Billing, backing and payouts' },
  { id: 'tournament', label: 'Tournaments' },
  { id: 'bug', label: 'Report a bug' },
  { id: 'other', label: 'Something else' },
] as const

export type SupportCategory = (typeof SUPPORT_CATEGORIES)[number]['id']
export type TicketStatus = 'open' | 'resolved'

export type SupportTicket = {
  id: string
  userId: string
  userName: string
  email: string
  category: SupportCategory
  subject: string
  message: string
  status: TicketStatus
  reply: string
  createdAt: string
}

const COLLECTION = 'supportTickets'

function toTicket(id: string, data: FirebaseFirestore.DocumentData): SupportTicket {
  const created = data.createdAt?.toDate?.() as Date | undefined
  return {
    id,
    userId: String(data.userId ?? ''),
    userName: String(data.userName ?? ''),
    email: String(data.email ?? ''),
    category: data.category ?? 'other',
    subject: String(data.subject ?? ''),
    message: String(data.message ?? ''),
    status: data.status === 'resolved' ? 'resolved' : 'open',
    reply: String(data.reply ?? ''),
    createdAt: created ? created.toISOString() : '',
  }
}

export async function createTicket(user: SessionUser, input: { category: unknown; subject: unknown; message: unknown }) {
  if (!isFirebaseConfigured()) throw new HttpError(503, 'Support is not available yet.')
  const category = SUPPORT_CATEGORIES.find((c) => c.id === input.category)?.id
  if (!category) throw new HttpError(400, 'Choose an issue category.')
  const subject = String(input.subject ?? '').trim()
  const message = String(input.message ?? '').trim()
  if (subject.length < 3 || subject.length > 120) throw new HttpError(400, 'Subject must be 3 to 120 characters.')
  if (message.length < 10 || message.length > 3000) throw new HttpError(400, 'Describe the issue in 10 to 3000 characters.')

  const recent = await firestore().collection(COLLECTION).where('userId', '==', user.id).where('status', '==', 'open').limit(10).get()
  if (recent.size >= 5) throw new HttpError(429, 'You already have several open tickets. Please wait for a reply.')

  const ref = await firestore().collection(COLLECTION).add({
    userId: user.id,
    userName: user.name,
    email: user.email,
    category,
    subject,
    message,
    status: 'open',
    reply: '',
    createdAt: new Date(),
  })

  const categoryLabel = SUPPORT_CATEGORIES.find((c) => c.id === category)?.label ?? category
  await Promise.all([
    sendEmail({
      to: adminEmails(),
      subject: `[Support] New ticket: ${subject}`,
      text: `${user.name} (${user.email}) opened a ticket.\n\nCategory: ${categoryLabel}\nSubject: ${subject}\n\n${message}\n\nTicket ID: ${ref.id}\nReview it in the admin Support queue.`,
    }),
    sendEmail({
      to: user.email,
      subject: `We received your ticket: ${subject}`,
      text: `Hi ${user.name},\n\nThanks for contacting Dream Galaxy EST support. We received your ticket and will reply as soon as we can. You will also see the answer in your notifications and on the Support page.\n\nCategory: ${categoryLabel}\nSubject: ${subject}\n\nTicket ID: ${ref.id}`,
    }),
  ])
  return ref.id
}

export async function listUserTickets(userId: string): Promise<SupportTicket[]> {
  if (!isFirebaseConfigured()) return []
  const snap = await firestore().collection(COLLECTION).where('userId', '==', userId).limit(50).get()
  return snap.docs.map((d) => toTicket(d.id, d.data())).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

export async function listAllTickets(status: TicketStatus): Promise<SupportTicket[]> {
  if (!isFirebaseConfigured()) return []
  const snap = await firestore().collection(COLLECTION).where('status', '==', status).limit(100).get()
  return snap.docs.map((d) => toTicket(d.id, d.data())).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

export async function resolveTicket(admin: SessionUser, id: string, reply: unknown) {
  if (!isFirebaseConfigured()) throw new HttpError(503, 'Support is not available yet.')
  const text = String(reply ?? '').trim()
  if (text.length < 2 || text.length > 2000) throw new HttpError(400, 'Write a reply of up to 2000 characters.')
  const ref = firestore().collection(COLLECTION).doc(String(id).replace(/[^A-Za-z0-9_-]/g, ''))
  const snap = await ref.get()
  if (!snap.exists) throw new HttpError(404, 'Ticket not found.')
  const data = snap.data() ?? {}
  await ref.update({ status: 'resolved', reply: text, resolvedAt: new Date(), resolvedBy: admin.id })
  await createNotifications([
    { userId: String(data.userId), type: 'system', title: 'Support replied to your ticket', message: text.slice(0, 200), link: '/support' },
  ]).catch(() => undefined)
  if (data.email) {
    await sendEmail({
      to: String(data.email),
      subject: `Support replied: ${String(data.subject ?? 'your ticket')}`,
      text: `Hi ${String(data.userName ?? 'there')},\n\nOur support team replied to your ticket "${String(data.subject ?? '')}":\n\n${text}\n\nTicket ID: ${ref.id}`,
    })
  }
  await logAudit(admin, 'support.resolve', { ticketId: ref.id })
}
