'use client'

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { StreamPlayer } from './stream-player'
import { BackerProgress, BottomBar, BrTicker, ChatFeed, SrPill } from './stream-hud'
import { neighbor, type LiveStream } from '@/lib/live-demo-streams'

const SWIPE_THRESHOLD = 80

export function LiveViewer({ stream }: { stream: LiveStream }) {
  const router = useRouter()
  const startY = useRef<number | null>(null)
  const wheelLock = useRef(false)
  const [offset, setOffset] = useState(0)
  const [backers, setBackers] = useState(stream.backers)
  const [backed, setBacked] = useState(false)
  const [sent, setSent] = useState<{ id: number; user: string; text: string }[]>([])

  function go(dir: 1 | -1) {
    const next = neighbor(stream.id, dir)
    if (next) router.push(`/live/${next}`)
  }

  function endSwipe(y: number) {
    if (startY.current === null) return
    const delta = y - startY.current
    startY.current = null
    setOffset(0)
    if (delta < -SWIPE_THRESHOLD) go(1)
    else if (delta > SWIPE_THRESHOLD) go(-1)
  }

  return (
    <main
      className="fixed inset-0 touch-none overflow-hidden bg-black text-white select-none"
      onPointerDown={(e) => {
        if ((e.target as HTMLElement).closest('form,button')) return
        startY.current = e.clientY
      }}
      onPointerMove={(e) => startY.current !== null && setOffset((e.clientY - startY.current) / 4)}
      onPointerUp={(e) => endSwipe(e.clientY)}
      onPointerCancel={() => { startY.current = null; setOffset(0) }}
      onWheel={(e) => {
        if (wheelLock.current || Math.abs(e.deltaY) < 40) return
        wheelLock.current = true
        go(e.deltaY > 0 ? 1 : -1)
        setTimeout(() => (wheelLock.current = false), 700)
      }}
    >
      <div
        key={stream.id}
        className="absolute inset-0 transition-transform duration-200"
        style={{ transform: `translateY(${offset}px)` }}
      >
        <StreamPlayer url={stream.flvUrl} />
      </div>

      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/50 via-transparent to-black/70" />

      <div className="absolute inset-x-0 top-0 flex flex-col gap-3 p-4 pt-[max(1rem,env(safe-area-inset-top))]">
        <div className="flex items-start justify-between gap-2">
          <SrPill player={stream.player} rating={stream.skillRating} />
          <span className="rounded-md bg-destructive px-2 py-1 text-xs font-bold tracking-wide">LIVE</span>
        </div>
        <div className="flex"><BrTicker /></div>
        <BackerProgress backers={backers} goal={stream.backerGoal} />
      </div>

      <div className="absolute inset-x-0 bottom-0 flex flex-col gap-3 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <ChatFeed extra={sent} />
        <BottomBar
          backed={backed}
          onBack={() => { setBacked(true); setBackers((b) => Math.min(stream.backerGoal, b + 1)) }}
          onSend={(text) => setSent((s) => [...s.slice(-5), { id: Date.now(), user: 'You', text: `#CloutBook ${text}` }])}
        />
      </div>
    </main>
  )
}
