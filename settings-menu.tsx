'use client'

import { useEffect, useId, useState } from 'react'
import useSWR from 'swr'
import { Loader2, TriangleAlert } from 'lucide-react'
import { PlayerAvatar, AVATAR_IDS } from '@/components/player-avatar'
import { SignOutButton } from '@/components/sign-out-button'
import { Button } from '@/components/ui/button'
import { Modal, fieldClass } from '@/components/ui/modal'
import { TAG_PATTERN } from '@/lib/tag-pattern'
import { cn } from '@/lib/utils'

type Tab = 'profile' | 'notifications' | 'security' | 'danger'
type ProfileData = { tag: string; displayName: string; bio: string; avatar: string; email: string }
type Prefs = { inApp: Record<string, boolean>; email: Record<string, boolean> }

const TABS: { id: Tab; label: string }[] = [
  { id: 'profile', label: 'Profile' },
  { id: 'notifications', label: 'Notifications' },
  { id: 'security', label: 'Security' },
  { id: 'danger', label: 'Danger zone' },
]

const PREF_ROWS = [
  { key: 'matchAlerts', label: 'Match alerts', hint: 'Starts, results and cancellations for matches you play or back.' },
  { key: 'payouts', label: 'Payouts & refunds', hint: 'Wallet credits, refunds and payout status.' },
  { key: 'announcements', label: 'Platform announcements', hint: 'News, rule changes and maintenance.' },
] as const

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { cache: 'no-store' })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body.error ?? 'Request failed')
  return body as T
}

async function send(url: string, method: string, payload: unknown) {
  const res = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw Object.assign(new Error(body.error ?? 'Request failed'), { blockers: body.blockers as string[] | undefined })
  return body
}

function Notice({ tone, children }: { tone: 'ok' | 'bad'; children: React.ReactNode }) {
  return (
    <p role={tone === 'bad' ? 'alert' : 'status'} className={cn('text-sm', tone === 'bad' ? 'text-destructive' : 'text-success')}>
      {children}
    </p>
  )
}

function Field({ label, children }: { label: string; children: (id: string) => React.ReactNode }) {
  const id = useId()
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-xs font-medium text-muted-foreground">
        {label}
      </label>
      {children(id)}
    </div>
  )
}

function ProfileTab({ profile, onSaved }: { profile: ProfileData; onSaved: () => void }) {
  const [displayName, setDisplayName] = useState(profile.displayName)
  const [tag, setTag] = useState(profile.tag)
  const [bio, setBio] = useState(profile.bio)
  const [avatar, setAvatar] = useState(profile.avatar)
  const [remoteStatus, setTagStatus] = useState<{ tag: string; ok: boolean; text: string } | null>(null)
  const [pending, setPending] = useState(false)
  const [result, setResult] = useState<{ tone: 'ok' | 'bad'; text: string } | null>(null)

  const trimmedTag = tag.trim()
  const tagStatus: { ok: boolean; text: string } | null =
    trimmedTag === profile.tag
      ? null
      : !TAG_PATTERN.test(trimmedTag)
        ? { ok: false, text: 'Use 3-20 letters, numbers or underscores.' }
        : remoteStatus?.tag === trimmedTag
          ? remoteStatus
          : null

  useEffect(() => {
    const value = tag.trim()
    if (value === profile.tag || !TAG_PATTERN.test(value)) return
    let cancelled = false
    const timer = setTimeout(async () => {
      try {
        const check = await getJson<{ available: boolean; reason?: string }>(`/api/user/profile?checkTag=${encodeURIComponent(value)}`)
        if (!cancelled) setTagStatus({ tag: value, ok: check.available, text: check.available ? 'Gamertag is available.' : (check.reason ?? 'That gamertag is taken.') })
      } catch {
        if (!cancelled) setTagStatus(null)
      }
    }, 350)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [tag, profile.tag])

  async function save(event: React.FormEvent) {
    event.preventDefault()
    setPending(true)
    setResult(null)
    try {
      await send('/api/user/profile', 'PATCH', { displayName, tag: tag.trim(), bio, avatar })
      setResult({ tone: 'ok', text: 'Profile saved.' })
      onSaved()
    } catch (e) {
      setResult({ tone: 'bad', text: e instanceof Error ? e.message : 'Could not save.' })
    } finally {
      setPending(false)
    }
  }

  return (
    <form onSubmit={save} className="flex flex-col gap-4">
      <fieldset className="flex flex-col gap-2">
        <legend className="text-xs font-medium text-muted-foreground">Avatar</legend>
        <div className="flex flex-wrap gap-2">
          {AVATAR_IDS.map((id) => (
            <button
              key={id}
              type="button"
              aria-pressed={avatar === id}
              onClick={() => setAvatar(id)}
              className={cn(
                'rounded-full p-0.5 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none',
                avatar === id ? 'ring-2 ring-primary' : 'opacity-70 hover:opacity-100',
              )}
            >
              <PlayerAvatar avatar={id} tag={tag || profile.tag} className="size-10 text-xs" />
              <span className="sr-only">{id}</span>
            </button>
          ))}
        </div>
      </fieldset>
      <Field label="Display name">
        {(id) => <input id={id} value={displayName} onChange={(e) => setDisplayName(e.target.value)} maxLength={40} required className={fieldClass} />}
      </Field>
      <Field label="Gamertag">
        {(id) => (
          <>
            <input id={id} value={tag} onChange={(e) => setTag(e.target.value)} maxLength={20} required className={fieldClass} aria-invalid={tagStatus ? !tagStatus.ok : undefined} />
            {tagStatus ? <p className={cn('text-xs', tagStatus.ok ? 'text-success' : 'text-destructive')}>{tagStatus.text}</p> : null}
          </>
        )}
      </Field>
      <Field label="Bio">
        {(id) => <textarea id={id} value={bio} onChange={(e) => setBio(e.target.value)} maxLength={280} rows={3} className={fieldClass} />}
      </Field>
      {result ? <Notice tone={result.tone}>{result.text}</Notice> : null}
      <Button type="submit" size="lg" disabled={pending || tagStatus?.ok === false} className="self-start">
        {pending ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
        Save profile
      </Button>
    </form>
  )
}

function NotificationsTab() {
  const { data, mutate, error } = useSWR<{ prefs: Prefs }>('/api/user/preferences', getJson, { revalidateOnFocus: false })
  const [failure, setFailure] = useState<string | null>(null)

  async function toggle(group: 'inApp' | 'email', key: string, value: boolean) {
    if (!data) return
    setFailure(null)
    const next = { prefs: { ...data.prefs, [group]: { ...data.prefs[group], [key]: value } } }
    try {
      await mutate(send('/api/user/preferences', 'PATCH', { [group]: { [key]: value } }), { optimisticData: next, rollbackOnError: true, revalidate: false })
    } catch (e) {
      setFailure(e instanceof Error ? e.message : 'Could not save.')
    }
  }

  if (error) return <Notice tone="bad">Could not load your preferences.</Notice>
  if (!data) return <p className="text-sm text-muted-foreground">Loading…</p>

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-[1fr_auto_auto] items-center gap-x-5 gap-y-3 text-sm">
        <span />
        <span className="text-xs font-medium text-muted-foreground">In-app</span>
        <span className="text-xs font-medium text-muted-foreground">Email</span>
        {PREF_ROWS.map((row) => (
          <PrefRow key={row.key} row={row} prefs={data.prefs} onToggle={toggle} />
        ))}
      </div>
      {failure ? <Notice tone="bad">{failure}</Notice> : null}
    </div>
  )
}

function PrefRow({
  row,
  prefs,
  onToggle,
}: {
  row: (typeof PREF_ROWS)[number]
  prefs: Prefs
  onToggle: (group: 'inApp' | 'email', key: string, value: boolean) => void
}) {
  return (
    <>
      <span className="flex flex-col">
        <span className="font-medium">{row.label}</span>
        <span className="text-xs text-muted-foreground">{row.hint}</span>
      </span>
      {(['inApp', 'email'] as const).map((group) => (
        <label key={group} className="flex justify-center">
          <input
            type="checkbox"
            checked={Boolean(prefs[group][row.key])}
            onChange={(e) => onToggle(group, row.key, e.target.checked)}
            className="size-4 accent-primary"
          />
          <span className="sr-only">
            {row.label} {group === 'inApp' ? 'in-app' : 'email'}
          </span>
        </label>
      ))}
    </>
  )
}

function SecurityTab() {
  const [currentPassword, setCurrent] = useState('')
  const [newPassword, setNew] = useState('')
  const [confirmPassword, setConfirm] = useState('')
  const [pending, setPending] = useState(false)
  const [result, setResult] = useState<{ tone: 'ok' | 'bad'; text: string } | null>(null)

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    setPending(true)
    setResult(null)
    try {
      await send('/api/user/change-password', 'POST', { currentPassword, newPassword, confirmPassword })
      setResult({ tone: 'ok', text: 'Password updated. Other devices were signed out.' })
      setCurrent('')
      setNew('')
      setConfirm('')
    } catch (e) {
      setResult({ tone: 'bad', text: e instanceof Error ? e.message : 'Could not update password.' })
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <form onSubmit={submit} className="flex flex-col gap-4">
        <Field label="Current password">
          {(id) => <input id={id} type="password" autoComplete="current-password" value={currentPassword} onChange={(e) => setCurrent(e.target.value)} required className={fieldClass} />}
        </Field>
        <Field label="New password (8+ characters)">
          {(id) => <input id={id} type="password" autoComplete="new-password" minLength={8} value={newPassword} onChange={(e) => setNew(e.target.value)} required className={fieldClass} />}
        </Field>
        <Field label="Confirm new password">
          {(id) => <input id={id} type="password" autoComplete="new-password" minLength={8} value={confirmPassword} onChange={(e) => setConfirm(e.target.value)} required className={fieldClass} />}
        </Field>
        {result ? <Notice tone={result.tone}>{result.text}</Notice> : null}
        <Button type="submit" size="lg" disabled={pending} className="self-start">
          {pending ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
          Change password
        </Button>
      </form>
      <div className="border-t border-border pt-4">
        <SignOutButton />
      </div>
    </div>
  )
}

function DangerTab() {
  const { data } = useSWR<{ blockers: string[] }>('/api/user/account', getJson, { revalidateOnFocus: false })
  const [phrase, setPhrase] = useState('')
  const [password, setPassword] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [blockers, setBlockers] = useState<string[]>([])
  const shown = blockers.length ? blockers : (data?.blockers ?? [])
  const ready = phrase === 'DELETE' && password.length > 0 && shown.length === 0

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    setPending(true)
    setError(null)
    try {
      const body = await send('/api/user/account', 'DELETE', { confirmation: phrase, password })
      window.location.replace(body.redirect ?? '/sign-in')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not delete your account.')
      setBlockers((e as { blockers?: string[] }).blockers ?? [])
      setPending(false)
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4 rounded-xl border border-destructive/50 bg-destructive/5 p-4">
      <div className="flex items-start gap-3">
        <TriangleAlert className="mt-0.5 size-5 shrink-0 text-destructive" aria-hidden="true" />
        <div>
          <h3 className="font-display text-sm font-bold tracking-wide uppercase">Danger zone — Delete account</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Your profile is anonymized and your login is removed. Wallet, escrow and audit history are kept for the other players involved. This
            cannot be undone.
          </p>
        </div>
      </div>
      {shown.length ? (
        <div role="alert" className="rounded-lg border border-destructive/40 p-3 text-sm">
          <p className="font-medium">Resolve these before deleting:</p>
          <ul className="mt-1 list-disc pl-5 text-muted-foreground">
            {shown.map((b) => (
              <li key={b}>{b}</li>
            ))}
          </ul>
        </div>
      ) : null}
      <Field label="Type DELETE to confirm">
        {(id) => <input id={id} value={phrase} onChange={(e) => setPhrase(e.target.value)} autoComplete="off" className={fieldClass} />}
      </Field>
      <Field label="Current password">
        {(id) => <input id={id} type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className={fieldClass} />}
      </Field>
      {error ? <Notice tone="bad">{error}</Notice> : null}
      <Button type="submit" variant="destructive" size="lg" disabled={!ready || pending} className="self-start">
        {pending ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
        Delete my account
      </Button>
    </form>
  )
}

export function SettingsMenu({ tag, avatar }: { tag: string; avatar: string }) {
  const [open, setOpen] = useState(false)
  const [tab, setTab] = useState<Tab>('profile')
  const { data: profile, mutate } = useSWR<ProfileData>(open ? '/api/user/profile' : null, getJson, { revalidateOnFocus: false })

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        className="flex size-9 items-center justify-center rounded-full focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
      >
        <PlayerAvatar avatar={avatar} tag={tag} className="size-9 text-xs" />
        <span className="sr-only">Account settings</span>
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title="Settings" description={`Signed in as ${tag}`} className="sm:max-w-xl">
        <div role="tablist" aria-label="Settings sections" className="flex gap-1 overflow-x-auto border-b border-border px-3 pt-2">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className={cn(
                'shrink-0 rounded-t-lg border-b-2 px-3 py-2 text-sm font-medium focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none',
                tab === t.id ? 'border-primary text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground',
                t.id === 'danger' && tab !== t.id && 'text-destructive/80',
              )}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div role="tabpanel" className="flex-1 overflow-y-auto px-5 py-5">
          {tab === 'profile' ? (
            profile ? (
              <ProfileTab key={profile.tag + profile.avatar} profile={profile} onSaved={() => mutate().then(() => window.location.reload())} />
            ) : (
              <p className="text-sm text-muted-foreground">Loading…</p>
            )
          ) : null}
          {tab === 'notifications' ? <NotificationsTab /> : null}
          {tab === 'security' ? <SecurityTab /> : null}
          {tab === 'danger' ? <DangerTab /> : null}
        </div>
      </Modal>
    </>
  )
}
