import type { Metadata } from 'next'
import { headers } from 'next/headers'
import { notFound } from 'next/navigation'
import { PageHeader } from '@/components/panel'
import { LiveRoom } from '@/components/live/live-room'
import { LiveViewer } from '@/components/live/live-viewer'
import { getMatch } from '@/lib/bracket'
import { getEvent } from '@/lib/events'
import { STREAMS, getStream } from '@/lib/live-demo-streams'
import { getLiveUser } from '@/lib/live/session-user'
import { MATCH_ID_PATTERN } from '@/lib/live/types'

type Props = {
  params: Promise<{ streamId: string }>
  searchParams: Promise<{ src?: string }>
}

const isFeaturedStream = (id: string) => STREAMS.some((s) => s.id === id)

async function describeMatch(matchId: string) {
  const match = await getMatch(matchId).catch(() => null)
  const title =
    match?.playerAName && match.playerBName ? `${match.playerAName} vs ${match.playerBName}` : `Match ${matchId.toUpperCase()}`
  const event = match ? await getEvent(match.tournamentId).catch(() => null) : null
  const eyebrow = [event?.name, match?.label].filter(Boolean).join(' · ') || 'Live match'
  return { title, eyebrow }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { streamId } = await params
  if (isFeaturedStream(streamId)) {
    const stream = getStream(streamId)
    return { title: `${stream.player} is live`, description: stream.title }
  }
  if (!MATCH_ID_PATTERN.test(streamId)) return { title: 'Live' }
  return { title: `${(await describeMatch(streamId)).title} · Live` }
}

export default async function LivePage({ params, searchParams }: Props) {
  const { streamId } = await params

  if (isFeaturedStream(streamId)) {
    const { src } = await searchParams
    const stream = getStream(streamId)
    return <LiveViewer stream={{ ...stream, flvUrl: src ?? stream.flvUrl }} />
  }

  if (!MATCH_ID_PATTERN.test(streamId)) notFound()
  const { title, eyebrow } = await describeMatch(streamId)
  const user = await getLiveUser(await headers())

  return (
    <div className="mx-auto flex max-w-7xl flex-col">
      <PageHeader
        eyebrow={eyebrow}
        title={title}
        description="Competitors broadcast their screen and webcam peer-to-peer; spectators watch both feeds in real time."
      />
      <LiveRoom
        key={streamId}
        matchId={streamId}
        defaultName={user?.name.slice(0, 32) ?? 'Spectator'}
        signedIn={Boolean(user)}
      />
    </div>
  )
}
