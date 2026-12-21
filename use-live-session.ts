'use client'

import { useEffect, useState, useSyncExternalStore } from 'react'
import { LiveSession } from '@/lib/live/live-session'

export function useLiveSession(matchId: string) {
  const [session] = useState(() => new LiveSession(matchId))
  const state = useSyncExternalStore(session.subscribe, session.getSnapshot, session.getServerSnapshot)

  useEffect(() => () => session.leave(), [session])

  return { session, state }
}
