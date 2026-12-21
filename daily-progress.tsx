import { CalendarCheck } from 'lucide-react'
import { ProgressBar } from '@/components/panel'
import { formatDollars, type DailyProgress, type PlayerMode } from '@/lib/progression'

export function DailyProgressTracker({ progress, mode }: { progress: DailyProgress; mode: PlayerMode }) {
  const stats = [
    { label: 'Players backed today', value: String(progress.playersBacked) },
    { label: 'Daily spend', value: `${formatDollars(progress.spentCents)} / ${formatDollars(progress.capCents)}` },
    {
      label: 'Remaining requirement',
      value: progress.complete ? 'Complete' : `${formatDollars(progress.remainingCents)} · up to ${progress.remainingPlayers} players`,
    },
  ]

  return (
    <div className="flex flex-col gap-4">
      <dl className="grid gap-4 sm:grid-cols-3">
        {stats.map((s) => (
          <div key={s.label}>
            <dt className="text-xs text-muted-foreground">{s.label}</dt>
            <dd className="mt-1 font-display text-lg font-bold tabular-nums">{s.value}</dd>
          </div>
        ))}
      </dl>
      <ProgressBar value={progress.spentCents} max={progress.capCents} />
      <p className="flex items-start gap-2 text-xs text-pretty text-muted-foreground">
        <CalendarCheck className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
        {mode === 'fan'
          ? 'Fan mode has no daily quota. Everything you back still counts toward your linked Competitor day and earns 2x Backer Rating.'
          : 'Backing higher-tier players uses more of your $25.00 day, so you never owe more than $25.00. The day resets at 00:00 UTC.'}
      </p>
    </div>
  )
}

export function PointsBreakdown({ sr, br, total }: { sr: number; br: number; total: number }) {
  const rows = [
    { label: 'Skill Rating', value: Math.floor(sr), hint: 'Earned by winning' },
    { label: 'Backer Rating', value: Math.floor(br), hint: 'Earned by backing' },
    { label: 'Total points', value: total, hint: 'Sets your tier' },
  ]
  return (
    <dl className="grid grid-cols-3 gap-3">
      {rows.map((r) => (
        <div key={r.label} className="rounded-lg bg-secondary/50 p-3">
          <dt className="text-xs text-muted-foreground">{r.label}</dt>
          <dd className="font-display text-xl font-bold tabular-nums">{r.value.toLocaleString('en-US')}</dd>
          <p className="text-[11px] text-muted-foreground">{r.hint}</p>
        </div>
      ))}
    </dl>
  )
}
