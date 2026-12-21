'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { SiteFooter } from '@/components/site-footer'
import {
  CircleHelp,
  LifeBuoy,
  Coins,
  CreditCard,
  Gamepad2,
  LayoutDashboard,
  Newspaper,
  Radio,
  Search,
  ShieldCheck,
  Swords,
  Trophy,
  UserRound,
  Users,
  Video,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import type { RankTier } from '@/lib/data'
import { RankBadge } from '@/components/rank-badge'
import { useQueue } from '@/components/queue-provider'
import type { PlayerMode } from '@/lib/progression'
import { BrandMark } from '@/components/brand-mark'
import { BackingAlerts } from '@/components/backing-alerts'
import { ReciprocityModal } from '@/components/reciprocity-modal'
import { SignOutButton } from '@/components/sign-out-button'
import { NotificationBell } from '@/components/notification-bell'
import { SettingsMenu } from '@/components/settings-menu'
import { PoliciesAgreementModal } from '@/components/policies-agreement-modal'

const navItems = [
  { href: '/', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/tournaments', label: 'Tournaments', icon: Trophy },
  { href: '/matchmaking', label: 'Matchmaking', icon: Swords },
  { href: '/lounges', label: 'Lounges', icon: Gamepad2 },
  { href: '/squads', label: 'Squads', icon: Users },
  { href: '/matches', label: 'Matches', icon: Radio },
  { href: '/go-live', label: 'Go Live Studio', icon: Video },
  { href: '/crowdfund', label: 'Crowdfund', icon: Coins },
  { href: '/news', label: 'News', icon: Newspaper },
  { href: '/billing', label: 'Billing', icon: CreditCard },
  { href: '/profile', label: 'Profile', icon: UserRound },
  { href: '/help', label: 'How To', icon: CircleHelp },
  { href: '/support', label: 'Support', icon: LifeBuoy },
]

const adminItem = { href: '/admin', label: 'Admin', icon: ShieldCheck }

function isActive(pathname: string, href: string) {
  return href === '/' ? pathname === '/' : pathname.startsWith(href)
}

export type ShellViewer = { tag: string; rating: number; tier: RankTier; mode: PlayerMode; avatar: string }

export function AppShell({ children, viewer, staff }: { children: React.ReactNode; viewer: ShellViewer | null; staff: boolean }) {
  const pathname = usePathname()
  const items = staff ? [...navItems, adminItem] : navItems
  const { total: queueTotal } = useQueue()

  return (
    <div className="flex min-h-dvh">
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-sidebar-border bg-sidebar/85 backdrop-blur-md lg:flex">
        <Link href="/" className="group flex flex-col items-center gap-3 px-6 pt-7 pb-6 text-center">
          <BrandMark className="size-24 transition-transform duration-300 group-hover:scale-105" sizes="96px" priority decorative />
          <span className="flex flex-col leading-tight">
            <span className="font-display text-xl font-bold tracking-wide uppercase">Dream Galaxy</span>
            <span className="text-xs font-semibold tracking-[0.4em] text-accent">EST</span>
          </span>
        </Link>

        <nav aria-label="Main" className="flex flex-1 flex-col gap-1 px-3">
          {items.map(({ href, label, icon: Icon }) => {
            const active = isActive(pathname, href)
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-sidebar-foreground/70 transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground',
                  active && 'bg-sidebar-accent text-sidebar-accent-foreground',
                )}
              >
                <Icon className={cn('size-4', active && 'text-primary')} aria-hidden="true" />
                {label}
              </Link>
            )
          })}
        </nav>

        <div className="m-3 rounded-xl border border-sidebar-border bg-sidebar-accent/50 p-4">
          {viewer ? (
            <>
              <div className="flex items-center gap-3">
                <span className="flex size-10 items-center justify-center rounded-full bg-primary/20 font-display text-sm font-bold text-primary">
                  {viewer.tag.slice(0, 2).toUpperCase()}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">{viewer.tag}</p>
                  <p className="text-xs text-muted-foreground">
                    {viewer.rating.toLocaleString('en-US')} pts · {viewer.mode === 'fan' ? 'Fan' : 'Competitor'}
                  </p>
                </div>
              </div>
              <RankBadge tier={viewer.tier} className="mt-3" />
              <SignOutButton className="mt-3" />
            </>
          ) : (
            <div className="flex flex-col gap-2 text-sm">
              <p className="text-muted-foreground">Sign in to track your rank and play ranked matches.</p>
              <Link href="/sign-in" className="font-semibold text-primary hover:underline">
                Sign in
              </Link>
            </div>
          )}
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 border-b border-border bg-background/80 backdrop-blur">
          <div className="flex h-16 items-center gap-4 px-4 md:px-8">
            <Link href="/" className="flex items-center gap-2 lg:hidden">
              <BrandMark className="size-10" sizes="40px" priority decorative />
              <span className="font-display font-bold tracking-wide uppercase">Dream Galaxy</span>
            </Link>
            <label className="relative hidden max-w-sm flex-1 md:block">
              <span className="sr-only">Search players, tournaments, news</span>
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <input
                type="search"
                placeholder="Search players, tournaments, news"
                className="h-9 w-full rounded-lg border border-input bg-secondary/60 pr-3 pl-9 text-sm placeholder:text-muted-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
              />
            </label>
            <div className="ml-auto flex items-center gap-3">
              <span className="hidden items-center gap-2 rounded-full border border-border px-3 py-1 text-xs text-muted-foreground sm:flex">
                <span
                  className={cn('size-2 rounded-full', queueTotal > 0 ? 'animate-pulse bg-success' : 'bg-muted-foreground/50')}
                  aria-hidden="true"
                />
                {queueTotal.toLocaleString()} {queueTotal === 1 ? 'player' : 'players'} in queue
              </span>
              {viewer ? <NotificationBell /> : null}
              {viewer ? <SettingsMenu tag={viewer.tag} avatar={viewer.avatar} /> : null}
              {viewer ? <SignOutButton variant="icon" className="lg:hidden" /> : null}
            </div>
          </div>
          <nav aria-label="Main mobile" className="flex gap-1 overflow-x-auto px-4 pb-3 lg:hidden">
            {items.map(({ href, label, icon: Icon }) => {
              const active = isActive(pathname, href)
              return (
                <Link
                  key={href}
                  href={href}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'flex shrink-0 items-center gap-2 rounded-full border border-border px-3 py-1.5 text-xs font-medium text-muted-foreground',
                    active && 'border-primary/50 bg-primary/15 text-foreground',
                  )}
                >
                  <Icon className="size-3.5" aria-hidden="true" />
                  {label}
                </Link>
              )
            })}
          </nav>
        </header>

        <main className="flex-1 px-4 py-6 md:px-8 md:py-8">
          {viewer ? (
            <div className="mx-auto max-w-7xl">
              <BackingAlerts />
            </div>
          ) : null}
          {children}
        </main>
        <SiteFooter />
        {viewer ? <PoliciesAgreementModal /> : null}
        {viewer ? <ReciprocityModal /> : null}
      </div>
    </div>
  )
}
