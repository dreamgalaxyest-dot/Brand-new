'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Modal, fieldClass } from '@/components/ui/modal'

export function DeleteUserDialog({ userId, name, email, disabled }: { userId: string; name: string; email: string; disabled?: boolean }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [blockers, setBlockers] = useState<string[]>([])

  async function submit() {
    setPending(true)
    setError(null)
    setBlockers([])
    try {
      const res = await fetch(`/api/admin/users/${userId}`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: reason.trim() }),
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) {
        setBlockers(Array.isArray(body.blockers) ? body.blockers : [])
        throw new Error(body.error ?? 'Could not delete this user.')
      }
      setOpen(false)
      router.refresh()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not delete this user.')
    } finally {
      setPending(false)
    }
  }

  return (
    <>
      <Button size="sm" variant="destructive" disabled={disabled} onClick={() => setOpen(true)} className="px-3">
        <Trash2 aria-hidden="true" />
        Delete user
      </Button>
      <Modal open={open} onClose={() => !pending && setOpen(false)} title="Delete user" description={`${name} · ${email}`}>
        <div className="flex flex-col gap-4 px-5 py-4">
          <p className="text-sm leading-relaxed text-muted-foreground">
            Their login and sessions are removed and their profile is anonymized. Wallet, escrow, rating and audit records are kept. This
            cannot be undone.
          </p>
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-muted-foreground">Reason (optional, saved to the audit log)</span>
            <input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} className={fieldClass} />
          </label>
          {error ? (
            <div role="alert" className="text-sm text-destructive">
              <p>{error}</p>
              {blockers.length ? (
                <ul className="mt-1 list-disc pl-5">
                  {blockers.map((b) => (
                    <li key={b}>{b}</li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}
          <div className="flex justify-end gap-2">
            <Button variant="outline" size="lg" disabled={pending} onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button variant="destructive" size="lg" disabled={pending} onClick={submit}>
              {pending ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
              Delete user
            </Button>
          </div>
        </div>
      </Modal>
    </>
  )
}
