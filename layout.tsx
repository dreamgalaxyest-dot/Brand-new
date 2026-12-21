import { Analytics } from '@vercel/analytics/next'
import type { Metadata, Viewport } from 'next'
import { Chakra_Petch, Inter } from 'next/font/google'
import { AppShell } from '@/components/app-shell'
import { QueueProvider } from '@/components/queue-provider'
import { SpaceBackdrop } from '@/components/space-backdrop'
import { getQueueSnapshot } from '@/lib/queue'
import { getStaffRoles } from '@/lib/roles'
import { getSessionUser } from '@/lib/session'
import { getViewer } from '@/lib/viewer'
import './globals.css'

const inter = Inter({ subsets: ['latin'], variable: '--font-inter' })
const chakra = Chakra_Petch({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-chakra',
})

export const metadata: Metadata = {
  title: {
    default: 'Dream Galaxy EST — Competitive Gaming Platform',
    template: '%s · Dream Galaxy EST',
  },
  description:
    'Live tournament brackets, solo and 1v1 matchmaking, crowdfunded bragging-rights tournaments, and rank tracking on Dream Galaxy EST.',
  generator: 'v0.app',
  icons: {
    icon: [
      { url: '/icon-light-32x32.png', media: '(prefers-color-scheme: light)' },
      { url: '/icon-dark-32x32.png', media: '(prefers-color-scheme: dark)' },
      { url: '/icon.svg', type: 'image/svg+xml' },
    ],
    apple: '/apple-icon.png',
  },
}

export const viewport: Viewport = {
  colorScheme: 'dark',
  themeColor: '#0a0c18',
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  const viewer = await getViewer().catch(() => null)
  const queue = await getQueueSnapshot(viewer?.userId)
  const staff = viewer ? (await getStaffRoles(await getSessionUser().catch(() => null))).length > 0 : false
  return (
    <html lang="en" className={`dark bg-background ${inter.variable} ${chakra.variable}`}>
      <body className="isolate antialiased">
        <SpaceBackdrop />
        <QueueProvider initial={queue}>
          <AppShell
            staff={staff}
            viewer={
              viewer
                ? { tag: viewer.tag, rating: viewer.totalPoints, tier: viewer.tier, mode: viewer.mode, avatar: viewer.avatar }
                : null
            }
          >
            {children}
          </AppShell>
        </QueueProvider>
        {process.env.NODE_ENV === 'production' && <Analytics />}
      </body>
    </html>
  )
}
