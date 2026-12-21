import Link from 'next/link'

const LINKS = [
  { href: '/help', label: 'How to' },
  { href: '/support', label: 'Support' },
  { href: '/news', label: 'News' },
]

export function SiteFooter() {
  return (
    <footer className="border-t border-border px-4 py-8 text-sm text-muted-foreground md:px-8">
      <div className="mx-auto flex max-w-7xl flex-col gap-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <p className="flex flex-wrap gap-x-4 gap-y-1 font-display font-semibold tracking-wide text-foreground">
            <span>#BraggingRights</span>
            <span>#CloutBook</span>
          </p>
          <nav aria-label="Footer" className="flex flex-wrap gap-4">
            {LINKS.map((l) => (
              <Link key={l.href} href={l.href} className="hover:text-foreground hover:underline">
                {l.label}
              </Link>
            ))}
          </nav>
        </div>
        <div className="flex flex-col gap-2 text-xs leading-relaxed">
          <p>
            Dream Galaxy EST is a skill-based competition and community platform. Participation is limited to users 18 or older (or the age of
            majority where they live) and is void where prohibited. Backing and crowdfunding involve real money, are not investments and carry no
            guarantee of return.
          </p>
          <p>
            Not for Fame matches award bragging rights only (#BR and #SR points) and cannot be backed. Game titles, logos and trademarks belong to their
            respective owners and are not endorsed by or affiliated with this platform.
          </p>
          <p>
            Use of this site is subject to our Terms of Service, Privacy Policy and Community Rules. Identity details submitted for verification are
            used only to prevent duplicate accounts.
          </p>
        </div>
        <p className="text-xs">&copy; 2024 DreamGalaxyEst LLC. Established 2024. All rights reserved.</p>
      </div>
    </footer>
  )
}
