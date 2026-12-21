'use client'

import { useActionState, useState } from 'react'
import { ChevronDown, Pencil } from 'lucide-react'
import { updateAuditEntryAction, type AdminState } from '@/app/actions/admin'
import { Button } from '@/components/ui/button'
import type { AuditEntry } from '@/lib/audit'

const fieldClass =
  'rounded-lg border border-input bg-background px-3 py-2 text-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none'

export function AuditLogEditor({ entries }: { entries: AuditEntry[] }) {
  const [openId, setOpenId] = useState<string | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)

  if (!entries.length) return <p className="text-sm text-muted-foreground">No staff actions recorded yet.</p>

  return (
    <ul className="flex flex-col divide-y divide-border text-sm">
      {entries.map((entry) => {
        const open = openId === entry.id
        const editing = editingId === entry.id
        return (
          <li key={entry.id} className="flex flex-col gap-2 py-2">
            <button
              type="button"
              onClick={() => setOpenId(open ? null : entry.id)}
              aria-expanded={open}
              className="flex w-full items-start justify-between gap-3 text-left"
            >
              <span className="flex min-w-0 flex-col gap-0.5">
                <span>
                  <span className="font-semibold">{entry.action}</span>{' '}
                  <span className="text-muted-foreground">by {entry.actorEmail}</span>
                  {entry.editedAt ? <span className="ml-2 rounded bg-muted px-1.5 py-0.5 text-xs text-muted-foreground">edited</span> : null}
                </span>
                <span className="truncate font-mono text-xs text-muted-foreground">{entry.detail.replace(/\s+/g, ' ')}</span>
              </span>
              <ChevronDown className={`mt-1 size-4 shrink-0 text-muted-foreground transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
            </button>

            {open ? (
              <div className="flex flex-col gap-3 rounded-lg border border-border bg-background/40 p-3">
                {editing ? (
                  <EditForm
                    entry={entry}
                    onDone={() => setEditingId(null)}
                  />
                ) : (
                  <>
                    <dl className="grid gap-2 text-xs sm:grid-cols-[7rem_1fr]">
                      <dt className="text-muted-foreground">Recorded</dt>
                      <dd>{entry.at ? new Date(entry.at).toLocaleString() : 'Unknown'}</dd>
                      <dt className="text-muted-foreground">Action</dt>
                      <dd className="font-mono">{entry.action}</dd>
                      <dt className="text-muted-foreground">Details</dt>
                      <dd>
                        <pre className="overflow-x-auto rounded-md bg-card p-2 font-mono text-xs whitespace-pre-wrap">{entry.detail}</pre>
                      </dd>
                      {entry.note ? (
                        <>
                          <dt className="text-muted-foreground">Admin note</dt>
                          <dd>{entry.note}</dd>
                        </>
                      ) : null}
                      {entry.editedAt ? (
                        <>
                          <dt className="text-muted-foreground">Last edit</dt>
                          <dd>
                            {entry.editedBy} on {new Date(entry.editedAt).toLocaleString()}
                          </dd>
                        </>
                      ) : null}
                      {entry.original ? (
                        <>
                          <dt className="text-muted-foreground">Original</dt>
                          <dd>
                            <p className="font-mono">{entry.original.action}</p>
                            <pre className="mt-1 overflow-x-auto rounded-md bg-card p-2 font-mono text-xs whitespace-pre-wrap">{entry.original.detail}</pre>
                          </dd>
                        </>
                      ) : null}
                    </dl>
                    <div>
                      <Button variant="outline" size="sm" onClick={() => setEditingId(entry.id)}>
                        <Pencil aria-hidden="true" />
                        Edit entry
                      </Button>
                    </div>
                  </>
                )}
              </div>
            ) : null}
          </li>
        )
      })}
    </ul>
  )
}

function EditForm({ entry, onDone }: { entry: AuditEntry; onDone: () => void }) {
  const [state, formAction, pending] = useActionState(
    async (prev: AdminState, formData: FormData) => {
      const result = await updateAuditEntryAction(entry.id, prev, formData)
      if (result.ok) onDone()
      return result
    },
    {} as AdminState,
  )

  return (
    <form action={formAction} className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <label htmlFor={`audit-action-${entry.id}`} className="text-xs font-medium">
          Action
        </label>
        <input id={`audit-action-${entry.id}`} name="action" defaultValue={entry.action} required maxLength={80} className={fieldClass} />
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor={`audit-detail-${entry.id}`} className="text-xs font-medium">
          Details (JSON)
        </label>
        <textarea id={`audit-detail-${entry.id}`} name="detail" defaultValue={entry.detail} rows={6} className={`${fieldClass} font-mono text-xs`} />
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor={`audit-note-${entry.id}`} className="text-xs font-medium">
          Admin note
        </label>
        <textarea id={`audit-note-${entry.id}`} name="note" defaultValue={entry.note} rows={2} maxLength={1000} className={fieldClass} />
      </div>
      {state.error ? (
        <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {state.error}
        </p>
      ) : null}
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? 'Saving…' : 'Save changes'}
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </form>
  )
}
