'use client'

import { useState } from 'react'
import useSWR from 'swr'
import { Check, Loader2 } from 'lucide-react'
import { Modal } from '@/components/ui/modal'
import { Button } from '@/components/ui/button'
import { POLICY_DOCS, type PolicyKey, type PolicyStatus } from '@/lib/policies'
import { cn } from '@/lib/utils'

async function fetcher(url: string): Promise<PolicyStatus> {
  const res = await fetch(url, { cache: 'no-store' })
  if (!res.ok) throw new Error('Could not load policy status')
  return res.json()
}

const EMPTY: Record<PolicyKey, boolean> = { terms: false, privacy: false, fairPlay: false }

/** Non-dismissible gate shown until the signed-in user accepts the current version of every policy. */
export function PoliciesAgreementModal() {
  const { data, mutate } = useSWR<PolicyStatus>('/api/user/policies/status', fetcher, { revalidateOnFocus: false })
  const [active, setActive] = useState<PolicyKey>('terms')
  const [checked, setChecked] = useState(EMPTY)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const open = Boolean(data?.needsAcceptance)
  const allChecked = checked.terms && checked.privacy && checked.fairPlay
  const doc = POLICY_DOCS.find((d) => d.key === active) ?? POLICY_DOCS[0]

  async function accept() {
    if (!allChecked || pending) return
    setPending(true)
    setError(null)
    try {
      const res = await fetch('/api/user/policies/accept', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(checked),
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(body.error ?? 'Could not save your acceptance.')
      await mutate(body as PolicyStatus, { revalidate: false })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save your acceptance.')
    } finally {
      setPending(false)
    }
  }

  return (
    <Modal
      open={open}
      dismissible={false}
      title="Before you continue"
      description="Review and authorize each document to use Dream Galaxy EST."
      className="sm:max-w-2xl"
    >
      <div role="tablist" aria-label="Policy documents" className="flex gap-1 overflow-x-auto border-b border-border px-3 pt-2">
        {POLICY_DOCS.map((d) => (
          <button
            key={d.key}
            type="button"
            role="tab"
            id={`policy-tab-${d.key}`}
            aria-selected={active === d.key}
            aria-controls="policy-panel"
            onClick={() => setActive(d.key)}
            className={cn(
              'flex shrink-0 items-center gap-1.5 rounded-t-lg border-b-2 px-3 py-2 text-sm font-medium focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none',
              active === d.key ? 'border-primary text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground',
            )}
          >
            {checked[d.key] ? <Check className="size-3.5 text-success" aria-hidden="true" /> : null}
            {d.title}
          </button>
        ))}
      </div>

      <div
        id="policy-panel"
        role="tabpanel"
        aria-labelledby={`policy-tab-${doc.key}`}
        tabIndex={0}
        className="max-h-64 flex-1 overflow-y-auto px-5 py-4 focus-visible:outline-none sm:max-h-72"
      >
        <p className="mb-3 text-xs text-muted-foreground">Version {data?.current[doc.key]}</p>
        <div className="flex flex-col gap-4">
          {doc.sections.map((s) => (
            <section key={s.heading}>
              <h3 className="text-sm font-semibold">{s.heading}</h3>
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{s.body}</p>
            </section>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-3 border-t border-border px-5 py-4">
        <ul className="flex flex-col gap-2">
          {POLICY_DOCS.map((d) => (
            <li key={d.key}>
              <label className="flex cursor-pointer items-start gap-3 text-sm">
                <input
                  type="checkbox"
                  checked={checked[d.key]}
                  onChange={(e) => setChecked((c) => ({ ...c, [d.key]: e.target.checked }))}
                  className="mt-0.5 size-4 shrink-0 accent-primary"
                />
                <span>{d.authorizeLabel}</span>
              </label>
            </li>
          ))}
        </ul>
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
          <Button
            variant="outline"
            size="lg"
            onClick={() => setChecked({ terms: true, privacy: true, fairPlay: true })}
            disabled={allChecked || pending}
          >
            Authorize &amp; Accept All
          </Button>
          <Button size="lg" onClick={accept} disabled={!allChecked || pending}>
            {pending ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
            Accept &amp; Continue
          </Button>
        </div>
      </div>
    </Modal>
  )
}
