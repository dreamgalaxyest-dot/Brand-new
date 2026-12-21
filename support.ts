'use server'

import { revalidatePath } from 'next/cache'
import { requireStaffRole } from '@/lib/roles'
import { HttpError, requireUser } from '@/lib/session'
import { createTicket, resolveTicket } from '@/lib/support'

export type SupportState = { error?: string; ok?: boolean }

function fail(error: unknown): SupportState {
  if (error instanceof HttpError) return { error: error.message }
  console.error('[support] unexpected failure', error)
  return { error: 'Something went wrong. Please try again.' }
}

export async function submitTicketAction(_prev: SupportState, formData: FormData): Promise<SupportState> {
  try {
    const user = await requireUser()
    await createTicket(user, {
      category: formData.get('category'),
      subject: formData.get('subject'),
      message: formData.get('message'),
    })
    revalidatePath('/support')
    return { ok: true }
  } catch (error) {
    return fail(error)
  }
}

export async function resolveTicketAction(id: string, _prev: SupportState, formData: FormData): Promise<SupportState> {
  try {
    const user = await requireUser()
    await requireStaffRole(user, 'moderation')
    await resolveTicket(user, id, formData.get('reply'))
    revalidatePath('/admin/support')
    return { ok: true }
  } catch (error) {
    return fail(error)
  }
}
