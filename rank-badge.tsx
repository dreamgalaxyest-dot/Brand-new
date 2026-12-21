import { cn } from '@/lib/utils'
import type { RankTier } from '@/lib/data'

const tierStyles: Record<RankTier, string> = {
  Bronze: 'border-orange-400/30 bg-orange-400/10 text-orange-300',
  Silver: 'border-slate-300/30 bg-slate-300/10 text-slate-200',
  Gold: 'border-gold/40 bg-gold/10 text-gold',
  Platinum: 'border-teal-300/30 bg-teal-300/10 text-teal-200',
  Diamond: 'border-accent/40 bg-accent/10 text-accent',
  Nebula: 'border-primary/50 bg-primary/15 text-violet-300',
  Supernova: 'border-gold/50 bg-gradient-to-r from-gold/20 to-primary/20 text-gold',
}

export function RankBadge({ tier, className }: { tier: RankTier; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 font-display text-xs font-semibold tracking-wide uppercase',
        tierStyles[tier],
        className,
      )}
    >
      <span className="size-1.5 rotate-45 bg-current" aria-hidden="true" />
      {tier}
    </span>
  )
}
