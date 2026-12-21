export const dynamic = 'force-dynamic'

const DEFAULT_STUN = ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302']

export function GET() {
  const iceServers: RTCIceServer[] = [{ urls: DEFAULT_STUN }]

  const turnUrls = process.env.TURN_URLS?.split(',').map((u) => u.trim()).filter(Boolean)
  if (turnUrls?.length && process.env.TURN_USERNAME && process.env.TURN_CREDENTIAL) {
    iceServers.push({
      urls: turnUrls,
      username: process.env.TURN_USERNAME,
      credential: process.env.TURN_CREDENTIAL,
    })
  }

  return Response.json(
    { iceServers, turn: iceServers.length > 1 },
    { headers: { 'Cache-Control': 'no-store' } },
  )
}
