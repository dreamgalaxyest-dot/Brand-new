import 'server-only'
import { firestore, isFirebaseConfigured } from '@/lib/firebase'
import { HttpError, type SessionUser } from '@/lib/session'

/** Append-only record of staff actions (`auditLog/{id}`). Never blocks the action it describes. */
export async function logAudit(actor: SessionUser, action: string, detail: Record<string, unknown> = {}): Promise<void> {
  if (!isFirebaseConfigured()) return
  try {
    await firestore().collection('auditLog').add({
      actorId: actor.id,
      actorEmail: actor.email,
      action,
      detail,
      at: new Date(),
    })
  } catch (error) {
    console.error('[audit] write failed', error)
  }
}

export type AuditEntry = {
  id: string
  actorEmail: string
  action: string
  detail: string
  note: string
  at: string
  editedBy: string | null
  editedAt: string | null
  /** Snapshot of the entry before its first edit, so changes stay traceable. */
  original: { action: string; detail: string } | null
}

export async function listAudit(limit = 30): Promise<AuditEntry[]> {
  if (!isFirebaseConfigured()) return []
  const snap = await firestore().collection('auditLog').orderBy('at', 'desc').limit(limit).get()
  return snap.docs.map((doc) => {
    const d = doc.data()
    return {
      id: doc.id,
      actorEmail: String(d.actorEmail ?? ''),
      action: String(d.action ?? ''),
      detail: JSON.stringify(d.detail ?? {}, null, 2),
      note: String(d.note ?? ''),
      at: d.at?.toDate?.().toISOString() ?? '',
      editedBy: d.editedBy ? String(d.editedBy) : null,
      editedAt: d.editedAt?.toDate?.().toISOString() ?? null,
      original: d.original ? { action: String(d.original.action ?? ''), detail: JSON.stringify(d.original.detail ?? {}, null, 2) } : null,
    }
  })
}

/** Super-admin edit of an existing log record. The first edit keeps the untouched original. */
export async function updateAudit(
  actor: SessionUser,
  id: string,
  input: { action: string; detail: string; note: string },
): Promise<void> {
  if (!isFirebaseConfigured()) throw new HttpError(503, 'The audit log is not available.')
  const action = input.action.trim().slice(0, 80)
  const note = input.note.trim().slice(0, 1000)
  if (!action) throw new HttpError(400, 'Action is required.')
  let detail: unknown
  try {
    detail = JSON.parse(input.detail || '{}')
  } catch {
    throw new HttpError(400, 'Details must be valid JSON.')
  }
  if (typeof detail !== 'object' || detail === null || Array.isArray(detail) || JSON.stringify(detail).length > 5000) {
    throw new HttpError(400, 'Details must be a JSON object under 5,000 characters.')
  }
  const ref = firestore().collection('auditLog').doc(id)
  await firestore().runTransaction(async (tx) => {
    const snap = await tx.get(ref)
    if (!snap.exists) throw new HttpError(404, 'Log entry not found.')
    const current = snap.data() ?? {}
    tx.update(ref, {
      action,
      detail,
      note,
      editedBy: actor.email,
      editedAt: new Date(),
      ...(current.original ? {} : { original: { action: current.action ?? '', detail: current.detail ?? {} } }),
    })
  })
}
