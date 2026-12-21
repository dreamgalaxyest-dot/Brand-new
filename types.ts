export type PeerRole = 'competitor' | 'spectator'

export type StreamKind = 'none' | 'camera' | 'screen' | 'screen+camera'

export type SignalType = 'offer' | 'answer' | 'ice' | 'meta'

export type PublicPeer = {
  peerId: string
  displayName: string
  role: PeerRole
  streamKind: StreamKind
  muted: boolean
}

export type JoinResponse = {
  self: PublicPeer
  secret: string
  peers: PublicPeer[]
}

export type PeersSnapshot = {
  peers: PublicPeer[]
  viewerCount: number
}

export type SignalEnvelope = {
  id: number
  from: string
  type: SignalType
  payload: unknown
}

/** Sent as a `meta` signal so receivers know which incoming MediaStream is the screen vs. the webcam. */
export type StreamMeta = {
  streams: Record<string, 'screen' | 'camera'>
}

export const SECRET_HEADER = 'x-live-peer-secret'

export const MAX_COMPETITORS = 2
export const MAX_SPECTATORS = 24
export const PEER_STALE_SECONDS = 30

export type QualityPreset = {
  id: 'source' | 'high' | 'saver'
  label: string
  detail: string
  width: number
  height: number
  frameRate: number
  screenKbps: number
  cameraKbps: number
}

export const QUALITY_PRESETS: QualityPreset[] = [
  { id: 'source', label: 'Source', detail: '1080p · 60fps', width: 1920, height: 1080, frameRate: 60, screenKbps: 6000, cameraKbps: 1500 },
  { id: 'high', label: 'High', detail: '720p · 30fps', width: 1280, height: 720, frameRate: 30, screenKbps: 2500, cameraKbps: 800 },
  { id: 'saver', label: 'Data saver', detail: '480p · 30fps', width: 854, height: 480, frameRate: 30, screenKbps: 900, cameraKbps: 300 },
]

export const MATCH_ID_PATTERN = /^[a-zA-Z0-9_-]{1,64}$/
