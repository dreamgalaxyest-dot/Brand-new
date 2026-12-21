'use client'

import useSWR, { SWRConfig } from 'swr'
import type { QueueSnapshot } from '@/lib/queue'

const QUEUE_KEY = '/api/queue'
const EMPTY: QueueSnapshot = { counts: { team: 0, duel: 0 }, mine: null, matchId: null }

async function fetchQueue(url: string): Promise<QueueSnapshot> {
  const res = await fetch(url, { cache: 'no-store' })
  if (!res.ok) throw new Error('Queue request failed')
  return res.json()
}

/** Seeds the shared SWR cache with the server snapshot so every consumer starts from the same numbers. */
export function QueueProvider({ initial, children }: { initial: QueueSnapshot; children: React.ReactNode }) {
  return <SWRConfig value={{ fallback: { [QUEUE_KEY]: initial } }}>{children}</SWRConfig>
}

/** The single source of queue state: the header badge and the queue card both read through this hook. */
export function useQueue() {
  const { data, mutate } = useSWR<QueueSnapshot>(QUEUE_KEY, fetchQueue, {
    refreshInterval: 5000,
    keepPreviousData: true,
  })
  const snapshot = data ?? EMPTY
  return { snapshot, total: snapshot.counts.team + snapshot.counts.duel, refresh: mutate }
}
