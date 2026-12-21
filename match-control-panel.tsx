'use client'

import { useEffect, useState } from 'react'
import { Loader2, OctagonX, Play, Trash2, UsersRound } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Modal } from '@/components/ui/modal'
import { CancelMatchDialog } from '@/components/admin/cancel-match-dialog'
import { EmptyState } from '@/components/panel'
import type { AdminMatchRow, MatchKind, OverrideAction } from '@/lib/match-overrides'

const FILTERS = ['all', 'pending', 'waiting', 'live', 'completed', 'stopped'] as const
type Filter = (typeof FILTERS)[number]

const LABELS: Record<string, string> = {
  crowdfunding: 'Waiting for backers',
  funded: 'Funded, pending start',
  matched: 'Pending start',
  live: 'Live',
  stopped: 'Stopped',
  complete: 'Completed',
  cancelled: 'Cancelled',
}

function bucket(status: string): Filter {
  if (status === 'crowdfunding') return 'waiting'
  if (status === 'funded' || status === 'matched') return 'pending'
  if (status === 'live') return 'live'
  if (status === 'stopped') return 'stopped'
  return 'completed'
}

const TONES: Record<string, string> = {
  live: 'bg-primary/15 text-primary',
  stopped: 'bg-destructive/10 text-destructive',
  cancelled: 'bg-destructive/10 text-destructive',
}

export function MatchControlPanel() {
  const [rows, setRows] = useState<AdminMatchRow[] | null>(null)
  const [filter, setFilter] = useState<Filter>('all')
  const [streamError, setStreamError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [toDelete, setToDelete] = useState<AdminMatchRow | null>(null)

  useEffect(() => {
    const source = new EventSource('/api/admin/matches/stream')
    source.addEventListener('matches', (event) => {
      setRows(JSON.parse((event as MessageEvent).data))
      setStreamError(null)
    })
    source.addEventListener('error', (event) => {
      const data = (event as MessageEvent).data
      if (data) setStreamError(JSON.parse(data).message)
    })
    return () => source.close()
  }, [])

  async function run(row: AdminMatchRow, action: OverrideAction) {
    setBusy(`${row.kind}:${row.id}`)
    setError(null)
    try {
      const res = await fetch(`/api/admin/matches/${row.id}/override`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind: row.kind satisfies MatchKind, action, confirm: action === 'delete' }),
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(body.error ?? 'Action failed.')
      setToDelete(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Action failed.')
      setToDelete(null)
    } finally {
      setBusy(null)
    }
  }

  const visible = (rows ?? []).filter((r) => filter === 'all' || bucket(r.status) === filter)

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filter matches">
        {FILTERS.map((f) => (
          <Button key={f} size="sm" variant={filter === f ? 'default' : 'outline'} onClick={() => setFilter(f)} className="capitalize">
            {f}
          </Button>
        ))}
      </div>
      {error && <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}
      {streamError && <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{streamError}</p>}
      {rows === null ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Loading matches…</p>
      ) : visible.length === 0 ? (
        <EmptyState title="No matches here" description="Matches in this state will appear as soon as they exist." />
      ) : (
        <ul className="flex flex-col gap-2">
          {visible.map((m) => {
            const key = `${m.kind}:${m.id}`
            const closed = m.status === 'complete' || m.status === 'cancelled'
            return (
              <li key={key} className="flex flex-col gap-3 rounded-xl border border-border bg-secondary/40 p-4 sm:flex-row sm:items-center">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate font-medium">{m.title}</p>
                    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${TONES[m.status] ?? 'bg-secondary text-muted-foreground'}`}>
                      {LABELS[m.status] ?? m.status}
                    </span>
                    <span className="rounded-full bg-secondary px-2 py-0.5 text-xs text-muted-foreground">{m.kind === 'auto' ? 'Auto-match' : 'Scheduled'}</span>
                  </div>
                  <p className="mt-1 flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1"><UsersRound className="size-3" /> {m.backerCount} backers</span>
                    {m.players.length > 0 && <span className="truncate">{m.players.join(' vs ')}</span>}
                  </p>
                </div>
                <div className="flex shrink-0 flex-wrap gap-2">
                  <Button size="sm" disabled={busy === key || closed || m.status === 'live'} onClick={() => run(m, 'start')}>
                    <Play /> Force start
                  </Button>
                  <Button size="sm" variant="outline" disabled={busy === key || (m.status !== 'live' && m.status !== 'matched')} onClick={() => run(m, 'stop')}>
                    <OctagonX /> Stop
                  </Button>
                  {m.kind === 'scheduled' ? <CancelMatchDialog matchId={m.id} title={m.title} disabled={closed || busy === key} /> : null}
                  <Button size="sm" variant="destructive" disabled={busy === key} onClick={() => setToDelete(m)}>
                    <Trash2 /> Delete
                  </Button>
                </div>
              </li>
            )
          })}
        </ul>
      )}

      <Modal
        open={toDelete !== null}
        onClose={() => setToDelete(null)}
        title="Delete this match permanently?"
        description={toDelete ? `"${toDelete.title}" and its backer records will be removed. Players and backers are notified. This cannot be undone.` : undefined}
      >
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={() => setToDelete(null)}>Keep match</Button>
          <Button variant="destructive" disabled={busy !== null} onClick={() => toDelete && run(toDelete, 'delete')}>
            {busy ? <Loader2 className="animate-spin" /> : <Trash2 />} Delete match
          </Button>
        </div>
      </Modal>
    </div>
  )
}
