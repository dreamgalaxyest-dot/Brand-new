'use client'

import { useEffect, useRef, useState } from 'react'
import { Flame, Send, Star, Users } from 'lucide-react'

const glass = 'bg-black/40 backdrop-blur-md text-white'

export function SrPill({ player, rating }: { player: string; rating: number }) {
  return (
    <div className={`flex items-center gap-2 rounded-full py-1 pl-1 pr-3 ${glass}`}>
      <span className="flex size-8 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-foreground">
        {player[0]}
      </span>
      <span className="text-sm font-semibold">{player}</span>
      <span className="rounded-full bg-white/15 px-2 py-0.5 text-xs font-bold tabular-nums">SR {rating}</span>
    </div>
  )
}

const BR_ITEMS = ['+12 BR from Mika', '+5 BR from Jo', '+40 BR from Dee', '+8 BR from Ravi', '+25 BR from Ana']

export function BrTicker() {
  const [i, setI] = useState(0)
  useEffect(() => {
    const t = setInterval(() => setI((n) => (n + 1) % BR_ITEMS.length), 2500)
    return () => clearInterval(t)
  }, [])
  return (
    <div className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ${glass}`} aria-live="polite">
      <Flame className="size-3.5 text-primary" aria-hidden />
      <span key={i} className="animate-in fade-in slide-in-from-bottom-1 duration-300">{BR_ITEMS[i]}</span>
    </div>
  )
}

export function BackerProgress({ backers, goal }: { backers: number; goal: number }) {
  const pct = Math.min(100, Math.round((backers / goal) * 100))
  return (
    <div className={`w-full rounded-2xl px-3 py-2 ${glass}`}>
      <div className="mb-1.5 flex items-center justify-between text-xs font-semibold">
        <span className="flex items-center gap-1"><Users className="size-3.5" aria-hidden />Backers</span>
        <span className="tabular-nums">{backers} / {goal}</span>
      </div>
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={goal}
        aria-valuenow={backers}
        aria-label="Backers progress"
        className="h-2 overflow-hidden rounded-full bg-white/20"
      >
        <div className="h-full rounded-full bg-primary transition-all duration-500" style={{ width: `${pct}%` }} />
      </div>
    </div>
  )
}

type Msg = { id: number; user: string; text: string }
const SEED = [
  ['Mika', 'that flick was insane'],
  ['Jo', 'backing this run'],
  ['Dee', 'CloutBook sent'],
  ['Ravi', 'GG next round'],
  ['Ana', 'SR climbing fast'],
]

export function ChatFeed({ extra }: { extra: Msg[] }) {
  const [seeded, setSeeded] = useState<Msg[]>([])
  const n = useRef(0)
  useEffect(() => {
    const t = setInterval(() => {
      const [user, text] = SEED[n.current % SEED.length]
      setSeeded((m) => [...m.slice(-5), { id: n.current++, user, text }])
    }, 1800)
    return () => clearInterval(t)
  }, [])
  const all = [...seeded, ...extra].sort((a, b) => a.id - b.id).slice(-6)
  return (
    <ul className="pointer-events-none flex max-h-48 flex-col justify-end gap-1.5 overflow-hidden [mask-image:linear-gradient(to_top,black_60%,transparent)]">
      {all.map((m) => (
        <li key={m.id} className={`w-fit max-w-[80%] animate-in fade-in slide-in-from-bottom-2 rounded-2xl px-3 py-1.5 text-sm ${glass}`}>
          <span className="mr-1.5 font-bold text-primary">{m.user}</span>
          {m.text}
        </li>
      ))}
    </ul>
  )
}

export function BottomBar({
  onSend,
  onBack,
  backed,
}: {
  onSend: (text: string) => void
  onBack: () => void
  backed: boolean
}) {
  const [value, setValue] = useState('')
  return (
    <form
      className="flex items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault()
        if (!value.trim()) return
        onSend(value.trim().slice(0, 140))
        setValue('')
      }}
    >
      <label htmlFor="clout" className="sr-only">Send a CloutBook recognition</label>
      <input
        id="clout"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        maxLength={140}
        placeholder="Send #CloutBook recognition"
        className={`min-w-0 flex-1 rounded-full px-4 py-3 text-sm placeholder:text-white/60 outline-none focus-visible:ring-2 focus-visible:ring-primary ${glass}`}
      />
      <button type="submit" aria-label="Send CloutBook" className={`flex size-11 shrink-0 items-center justify-center rounded-full ${glass}`}>
        <Send className="size-5" />
      </button>
      <button
        type="button"
        onClick={onBack}
        disabled={backed}
        className="flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-primary px-5 text-sm font-bold text-primary-foreground disabled:opacity-60"
      >
        <Star className="size-4" aria-hidden />
        {backed ? 'Backed' : 'Back'}
      </button>
    </form>
  )
}
