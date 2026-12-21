import Link from 'next/link'
import { Lock, TriangleAlert } from 'lucide-react'
import { LinkedAccountRow } from '@/components/linked-account-row'
import { getSessionUserId, listLinkedAccounts, type LinkedAccountView } from '@/lib/linked-accounts'
import { PLATFORMS } from '@/lib/platforms'

type LoadResult =
  | { state: 'signed-out' }
  | { state: 'error' }
  | { state: 'ready'; accounts: LinkedAccountView[] }

async function loadAccounts(): Promise<LoadResult> {
  try {
    const userId = await getSessionUserId()
    if (!userId) return { state: 'signed-out' }
    return { state: 'ready', accounts: await listLinkedAccounts(userId) }
  } catch (err) {
    console.error('[connected-accounts] failed to load', err)
    return { state: 'error' }
  }
}

export async function ConnectedAccounts() {
  const result = await loadAccounts()

  if (result.state === 'signed-out') {
    return (
      <Notice icon={<Lock className="size-4" aria-hidden="true" />}>
        <Link href="/sign-in" className="font-medium text-accent hover:underline">
          Sign in
        </Link>{' '}
        to link your PlayStation, Xbox, and Steam accounts.
      </Notice>
    )
  }

  if (result.state === 'error') {
    return (
      <Notice icon={<TriangleAlert className="size-4 text-destructive" aria-hidden="true" />}>
        Connected accounts are unavailable right now. Please try again shortly.
      </Notice>
    )
  }

  const byPlatform = new Map(result.accounts.map((a) => [a.platform, a]))

  return (
    <ul className="flex flex-col divide-y divide-border rounded-xl border border-border">
      {PLATFORMS.map((p) => (
        <li key={p.id}>
          <LinkedAccountRow platform={p} account={byPlatform.get(p.id) ?? null} />
        </li>
      ))}
    </ul>
  )
}

function Notice({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-dashed border-border bg-secondary/40 px-4 py-5 text-sm text-muted-foreground">
      {icon}
      <p>{children}</p>
    </div>
  )
}
