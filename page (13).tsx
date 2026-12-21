import type { Metadata } from 'next'
import Link from 'next/link'
import { PageHeader, Panel } from '@/components/panel'

export const metadata: Metadata = { title: 'How To' }

type Guide = { id: string; title: string; href?: string; summary: string; steps: string[] }

const GUIDES: Guide[] = [
  {
    id: 'account',
    title: 'Create and secure your account',
    href: '/profile',
    summary: 'Sign up, finish onboarding and lock the account down.',
    steps: [
      'Sign up with your email and a password, then pick a unique player tag during onboarding.',
      'Open Profile > Security. Enter your Social Security Number once so we can make sure each person has only one account. It is never shown again; only the last four digits are displayed.',
      'Turn on two-factor authentication: scan the QR code with an authenticator app, enter the 6-digit code, and store your backup codes somewhere safe.',
      'Only one device can be signed in at a time. Signing in somewhere new signs the old device out.',
    ],
  },
  {
    id: 'profile',
    title: 'Set up your profile and picture',
    href: '/profile',
    summary: 'Make your player card yours.',
    steps: [
      'Go to Profile and choose Upload picture to use your own image (PNG, JPG or WebP, up to 2 MB), or pick a built-in animated avatar.',
      'Fill in your hometown city and state. Matchmaking uses it to find players near you.',
      'Add your Twitch and YouTube channels so hosts and viewers can find your stream.',
      'Press Save.',
    ],
  },
  {
    id: 'matchmaking',
    title: 'Find a match with Matchmaking',
    href: '/matchmaking',
    summary: 'Queue up and get paired automatically.',
    steps: [
      'Open Matchmaking and pick a game.',
      'Choose Team or 1v1. Team replaces the old Solo Ranked queue.',
      'Choose Hometown to match against players from your own city and state instead of a region.',
      'Press Join queue. When enough players are found you are sent straight to the Match Setup Lobby.',
    ],
  },
  {
    id: 'lobby',
    title: 'Use the Match Setup Lobby',
    href: '/matchmaking',
    summary: 'Everything you do between being matched and the first round.',
    steps: [
      'The host chooses the match type: Team, 1v1 / King of the Hill, or Not for Fame (Bragging Rights).',
      'The host selects the game being played.',
      'To broadcast, the host pastes a YouTube or Twitch live URL into the stream box and saves it.',
      'Other players pick a side and press Join. The host admits everyone, then starts the match. Players follow the host stream on YouTube or Twitch.',
    ],
  },
  {
    id: 'go-live',
    title: 'Go Live and Not for Fame matches',
    href: '/matches',
    summary: 'Open a match yourself and stream it.',
    steps: [
      'On Matches, press Go Live to open a lobby, or Go Live: Not for Fame for bragging-rights play.',
      'Connect your YouTube or Twitch live URL in the lobby.',
      'Players choose a side and press Join. When you admit them all, the match starts instantly.',
      'Not for Fame matches award only #BR and #SR points, and nobody can back them.',
    ],
  },
  {
    id: 'results',
    title: 'Log your match results',
    summary: 'After a match ends, participants report what happened.',
    steps: [
      'When the match concludes, open its lobby and use Submit result.',
      'Enter the winner and scores, and add notes if anything was unusual.',
      'An admin is notified automatically, reviews your submission, and finalizes it. Points are awarded after verification.',
      'If the result is rejected you will be notified and can open a support ticket.',
    ],
  },
  {
    id: 'tournaments',
    title: 'Tournaments',
    href: '/tournaments',
    summary: 'Watch brackets live and run your own events.',
    steps: [
      'Browse events on Tournaments and open one to see its live bracket.',
      'To host, press Create tournament, name it, pick the game, and choose a format: Team or 1v1 / King of the Hill.',
      'When registration is full, press Start to build the bracket and begin round one.',
      'Report match scores from the bracket as games finish.',
    ],
  },
  {
    id: 'backing',
    title: 'Crowdfund and backing matches',
    href: '/crowdfund',
    summary: 'Support players and share in the result.',
    steps: [
      'Open Crowdfund or a match card and press Back.',
      'Choose an amount. Your backing is recorded against that match and shown in your ledger.',
      'Not for Fame matches cannot be backed.',
      'Track debts, repayments and payouts from Billing.',
    ],
  },
  {
    id: 'community',
    title: 'Lounges, squads and news',
    href: '/lounges',
    summary: 'Find people to play with.',
    steps: [
      'Lounges are open rooms for a game: join, chat plans, and leave any time.',
      'Squads are teams. Create one, review join requests, and vote on applicants.',
      'News posts platform updates. Turn on notifications to hear about new matches and payouts.',
    ],
  },
  {
    id: 'billing',
    title: 'Billing and membership',
    href: '/billing',
    summary: 'Plans, payments and payouts.',
    steps: [
      'Open Billing to choose a plan and manage your payment method.',
      'View payment history and payout status from the same page.',
      'Questions about a charge? Submit a Billing ticket on the Support page.',
    ],
  },
  {
    id: 'support',
    title: 'Getting help',
    href: '/support',
    summary: 'Contact the team.',
    steps: [
      'Open Support and choose the category closest to your problem.',
      'Add a subject and describe what happened.',
      'Submit. Replies appear on the Support page and in your notification bell.',
    ],
  },
]

export default function HelpPage() {
  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6">
      <PageHeader eyebrow="Learn" title="How To" description="A step-by-step guide to every feature on Dream Galaxy EST." />
      <nav aria-label="Guide sections" className="flex flex-wrap gap-2">
        {GUIDES.map((g) => (
          <a
            key={g.id}
            href={`#${g.id}`}
            className="rounded-full border border-border px-3 py-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            {g.title}
          </a>
        ))}
      </nav>
      {GUIDES.map((g) => (
        <Panel key={g.id} id={g.id} title={g.title} description={g.summary} href={g.href} hrefLabel="Open">
          <ol className="flex list-decimal flex-col gap-2 pl-5 text-sm leading-relaxed">
            {g.steps.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ol>
        </Panel>
      ))}
      <p className="text-sm text-muted-foreground">
        Still stuck?{' '}
        <Link href="/support" className="text-accent underline">
          Contact support
        </Link>
        .
      </p>
    </div>
  )
}
