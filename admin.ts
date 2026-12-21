'use server'

import { revalidatePath } from 'next/cache'
import { logAudit, updateAudit } from '@/lib/audit'
import { clearFeatured, featureMatch } from '@/lib/broadcast'
import { closeLounge } from '@/lib/lounges'
import { createPayoutEntry, reviewPayout, runPayouts } from '@/lib/payouts'
import { STAFF_ROLES, requireStaffRole, setStaffRoles } from '@/lib/roles'
import { setMatchStatus } from '@/lib/scheduled-matches'
import { HttpError, requireUser } from '@/lib/session'

export type AdminState = { error?: string; ok?: boolean; message?: string }

function fail(error: unknown): AdminState {
  if (error instanceof HttpError) return { error: error.message }
  console.error('[admin] unexpected failure', error)
  return { error: 'Something went wrong. Please try again.' }
}

async function run(work: () => Promise<string | void>, paths: string[]): Promise<AdminState> {
  try {
    const message = await work()
    for (const path of paths) revalidatePath(path)
    revalidatePath('/', 'layout')
    return { ok: true, message: message ?? undefined }
  } catch (error) {
    return fail(error)
  }
}

export const featureMatchAction = async (matchId: string) =>
  run(async () => featureMatch(await requireUser(), String(matchId)), ['/admin/broadcast'])

export const clearFeaturedAction = async () => run(async () => clearFeatured(await requireUser()), ['/admin/broadcast'])

export const closeLoungeAdminAction = async (id: string) =>
  run(async () => {
    const user = await requireUser()
    await requireStaffRole(user, 'moderation')
    await closeLounge(user, String(id))
    await logAudit(user, 'lounge.close', { id })
  }, ['/admin/moderation', '/lounges'])

export const setMatchStatusAdminAction = async (matchId: string, status: string) =>
  run(async () => {
    const user = await requireUser()
    await requireStaffRole(user, 'moderation')
    await setMatchStatus(user, String(matchId), String(status))
    await logAudit(user, 'match.status', { matchId, status })
  }, ['/admin/moderation', '/crowdfund', '/matches'])

export async function setStaffAction(_prev: AdminState, formData: FormData): Promise<AdminState> {
  const roles = formData.getAll('roles').filter((r): r is string => typeof r === 'string' && STAFF_ROLES.some((s) => s === r))
  return run(async () => {
    await setStaffRoles(await requireUser(), formData.get('email'), roles)
    return roles.length ? 'Roles saved.' : 'Staff access removed.'
  }, ['/admin/staff'])
}

export async function createPayoutAction(_prev: AdminState, formData: FormData): Promise<AdminState> {
  return run(async () => {
    await createPayoutEntry(await requireUser(), {
      tag: formData.get('tag'),
      amount: formData.get('amount'),
      note: formData.get('note'),
    })
    return 'Payout queued for review.'
  }, ['/admin/payouts'])
}

export const reviewPayoutAction = async (id: string, to: 'approved' | 'failed' | 'sent') =>
  run(async () => {
    if (to !== 'approved' && to !== 'failed' && to !== 'sent') throw new HttpError(400, 'Invalid request.')
    await reviewPayout(await requireUser(), String(id), to)
  }, ['/admin/payouts'])

export const runPayoutsAction = async () =>
  run(async () => {
    await requireStaffRole(await requireUser(), 'super')
    const result = await runPayouts()
    if (result.skipped) throw new HttpError(503, result.skipped)
    return `${result.submitted} sent to PayPal, ${result.held} held (missing PayPal link or identity check).`
  }, ['/admin/payouts'])

export async function updateAuditEntryAction(id: string, _prev: AdminState, formData: FormData): Promise<AdminState> {
  return run(async () => {
    const user = await requireUser()
    await requireStaffRole(user, 'super')
    await updateAudit(user, String(id), {
      action: String(formData.get('action') ?? ''),
      detail: String(formData.get('detail') ?? ''),
      note: String(formData.get('note') ?? ''),
    })
    await logAudit(user, 'audit.edit', { entryId: id })
    return 'Log entry updated.'
  }, ['/admin'])
}
