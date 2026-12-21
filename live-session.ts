import {
  fetchIceServers,
  joinMatch,
  leaveMatch,
  sendSignal,
  SignalingError,
  subscribeToEvents,
  updatePeer,
  type SignalingStatus,
} from './signaling-client'
import {
  QUALITY_PRESETS,
  type PeerRole,
  type PeersSnapshot,
  type PublicPeer,
  type QualityPreset,
  type SignalEnvelope,
  type SignalType,
  type StreamKind,
  type StreamMeta,
} from './types'

export type HealthLevel = 'good' | 'fair' | 'poor' | 'connecting' | 'down'

export type LinkHealth = {
  connection: RTCPeerConnectionState
  level: HealthLevel
  rttMs?: number
  lossPct?: number
  kbpsOut?: number
  kbpsIn?: number
  resolution?: string
}

export type RemoteFeed = { screen?: MediaStream; camera?: MediaStream }

export type LiveState = {
  phase: 'idle' | 'joining' | 'joined' | 'error'
  error?: string
  notice?: string
  self?: PublicPeer
  peers: PublicPeer[]
  viewerCount: number
  signaling: SignalingStatus | 'idle'
  turnConfigured: boolean
  live: boolean
  goingLive: boolean
  micOn: boolean
  cameraOn: boolean
  screenOn: boolean
  quality: QualityPreset['id']
  localCamera?: MediaStream
  localScreen?: MediaStream
  remotes: Record<string, RemoteFeed>
  links: Record<string, LinkHealth>
}

type PeerLink = {
  peerId: string
  pc: RTCPeerConnection
  polite: boolean
  makingOffer: boolean
  ignoreOffer: boolean
  queue: Promise<void>
  senders: Map<MediaStreamTrack, RTCRtpSender>
  remoteStreams: Map<string, MediaStream>
  remoteKinds: StreamMeta['streams']
  prev?: { at: number; bytesOut: number; bytesIn: number; lost: number; received: number }
}

const INITIAL_STATE: LiveState = {
  phase: 'idle',
  peers: [],
  viewerCount: 0,
  signaling: 'idle',
  turnConfigured: false,
  live: false,
  goingLive: false,
  micOn: true,
  cameraOn: true,
  screenOn: false,
  quality: 'high',
  remotes: {},
  links: {},
}

const FALLBACK_ICE: RTCIceServer[] = [{ urls: 'stun:stun.l.google.com:19302' }]
const STATS_INTERVAL_MS = 2_000

function preset(id: QualityPreset['id']) {
  return QUALITY_PRESETS.find((p) => p.id === id) ?? QUALITY_PRESETS[1]
}

function healthFrom(connection: RTCPeerConnectionState, rttMs?: number, lossPct?: number): HealthLevel {
  if (connection === 'new' || connection === 'connecting') return 'connecting'
  if (connection !== 'connected') return 'down'
  const rtt = rttMs ?? 0
  const loss = lossPct ?? 0
  if (rtt < 150 && loss < 2) return 'good'
  if (rtt < 300 && loss < 6) return 'fair'
  return 'poor'
}

/**
 * Owns the signaling subscription, local capture, and one RTCPeerConnection per remote peer.
 * Uses the "perfect negotiation" pattern so either side can (re)negotiate without glare.
 * Competitors connect to everyone; spectators connect only to competitors (receive-only mesh).
 */
export class LiveSession {
  private state: LiveState = INITIAL_STATE
  private listeners = new Set<() => void>()
  private links = new Map<string, PeerLink>()
  private iceServers: RTCIceServer[] = FALLBACK_ICE
  private secret?: string
  private unsubscribe?: () => void
  private statsTimer?: ReturnType<typeof setInterval>
  private onPageHide = () => this.leave()

  constructor(readonly matchId: string) {}

  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  getSnapshot = () => this.state

  getServerSnapshot = () => INITIAL_STATE

  private set(patch: Partial<LiveState>) {
    this.state = { ...this.state, ...patch }
    this.listeners.forEach((l) => l())
  }

  private get isCompetitor() {
    return this.state.self?.role === 'competitor'
  }

  async join(role: PeerRole, displayName: string) {
    if (this.state.phase === 'joining' || this.state.phase === 'joined') return
    this.set({ phase: 'joining', error: undefined, notice: undefined })
    try {
      const [ice, joined] = await Promise.all([
        fetchIceServers().catch(() => ({ iceServers: FALLBACK_ICE, turn: false })),
        joinMatch(this.matchId, role, displayName),
      ])
      this.iceServers = ice.iceServers
      this.secret = joined.secret
      this.set({
        phase: 'joined',
        self: joined.self,
        turnConfigured: ice.turn,
        peers: joined.peers,
        viewerCount: joined.peers.filter((p) => p.role === 'spectator').length + (role === 'spectator' ? 1 : 0),
      })
      this.syncLinks(joined.peers)
      this.unsubscribe = subscribeToEvents(this.matchId, joined.secret, {
        onPeers: (s) => this.handlePeers(s),
        onSignal: (s) => this.handleSignal(s),
        onStatus: (signaling) => this.set({ signaling }),
        onEvicted: () => {
          this.teardown()
          this.set({ ...INITIAL_STATE, phase: 'error', error: 'You were disconnected from this match. Join again to continue.' })
        },
      })
      this.statsTimer = setInterval(() => void this.collectStats(), STATS_INTERVAL_MS)
      window.addEventListener('pagehide', this.onPageHide)
    } catch (error) {
      const message =
        error instanceof SignalingError && error.status === 503
          ? 'Live signaling is offline right now. Try again shortly.'
          : error instanceof Error
            ? error.message
            : 'Could not join this match.'
      this.set({ phase: 'error', error: message })
    }
  }

  leave() {
    if (this.state.phase === 'idle') return
    const secret = this.secret
    this.teardown()
    if (secret) void leaveMatch(this.matchId, secret)
    this.set(INITIAL_STATE)
  }

  private teardown() {
    this.unsubscribe?.()
    this.unsubscribe = undefined
    if (this.statsTimer) clearInterval(this.statsTimer)
    window.removeEventListener('pagehide', this.onPageHide)
    this.stopLocalTracks()
    this.links.forEach((link) => link.pc.close())
    this.links.clear()
    this.secret = undefined
  }

  /* ---------- Broadcasting (competitors) ---------- */

  async goLive() {
    if (!this.isCompetitor || this.state.live || this.state.goingLive) return
    this.set({ goingLive: true, error: undefined, notice: undefined })
    const q = preset(this.state.quality)

    // getDisplayMedia needs the click's user activation, so it must run before any other await.
    const screen = await this.captureScreen(q)
    const camera = await navigator.mediaDevices
      .getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
        video: { width: { ideal: Math.min(q.width, 1280) }, height: { ideal: Math.min(q.height, 720) }, frameRate: { ideal: 30 } },
      })
      .catch(() => navigator.mediaDevices.getUserMedia({ audio: true }).catch(() => null))

    if (!screen && !camera) {
      this.set({ goingLive: false, notice: 'Allow camera, microphone, or screen access to go live.' })
      return
    }

    camera?.getVideoTracks().forEach((t) => (t.contentHint = 'motion'))
    camera?.getAudioTracks().forEach((t) => (t.enabled = this.state.micOn))
    camera?.getVideoTracks().forEach((t) => (t.enabled = this.state.cameraOn))

    this.set({
      localCamera: camera ?? undefined,
      localScreen: screen ?? undefined,
      screenOn: !!screen,
      live: true,
      goingLive: false,
      notice: !camera ? 'Camera and mic unavailable. Broadcasting screen only.' : !screen ? 'Screen share skipped. Broadcasting webcam only.' : undefined,
    })
    this.links.forEach((link) => this.attachLocal(link))
    await this.publishStreamKind()
    void this.patchSelf({ muted: !this.state.micOn || !camera?.getAudioTracks().length })
  }

  endLive() {
    if (!this.state.live) return
    this.stopLocalTracks()
    this.set({ live: false, screenOn: false, localCamera: undefined, localScreen: undefined })
    void this.publishStreamKind()
  }

  toggleMic() {
    const micOn = !this.state.micOn
    this.state.localCamera?.getAudioTracks().forEach((t) => (t.enabled = micOn))
    this.set({ micOn })
    if (this.state.live) void this.patchSelf({ muted: !micOn })
  }

  toggleCamera() {
    const cameraOn = !this.state.cameraOn
    this.state.localCamera?.getVideoTracks().forEach((t) => (t.enabled = cameraOn))
    this.set({ cameraOn })
    void this.publishStreamKind()
  }

  async toggleScreen() {
    if (!this.state.live) return
    if (this.state.localScreen) {
      this.stopScreen()
      return
    }
    const screen = await this.captureScreen(preset(this.state.quality))
    if (!screen) return
    this.set({ localScreen: screen, screenOn: true })
    this.links.forEach((link) => this.attachLocal(link))
    void this.publishStreamKind()
  }

  setQuality(id: QualityPreset['id']) {
    this.set({ quality: id })
    const q = preset(id)
    this.state.localScreen
      ?.getVideoTracks()
      .forEach((t) => void t.applyConstraints({ width: { ideal: q.width }, height: { ideal: q.height }, frameRate: { ideal: q.frameRate } }).catch(() => {}))
    this.state.localCamera
      ?.getVideoTracks()
      .forEach((t) => void t.applyConstraints({ width: { ideal: Math.min(q.width, 1280) }, height: { ideal: Math.min(q.height, 720) } }).catch(() => {}))
    this.links.forEach((link) => void this.applyEncodings(link))
  }

  private async captureScreen(q: QualityPreset) {
    if (!navigator.mediaDevices?.getDisplayMedia) return null
    try {
      const screen = await navigator.mediaDevices.getDisplayMedia({
        video: { width: { ideal: q.width }, height: { ideal: q.height }, frameRate: { ideal: q.frameRate } },
        audio: true,
      })
      screen.getVideoTracks().forEach((t) => {
        t.contentHint = 'motion'
        t.addEventListener('ended', () => this.stopScreen(), { once: true })
      })
      return screen
    } catch {
      return null
    }
  }

  private stopScreen() {
    const screen = this.state.localScreen
    if (!screen) return
    screen.getTracks().forEach((track) => {
      track.stop()
      this.detachTrack(track)
    })
    this.set({ localScreen: undefined, screenOn: false })
    void this.publishStreamKind()
  }

  private stopLocalTracks() {
    for (const stream of [this.state.localCamera, this.state.localScreen]) {
      stream?.getTracks().forEach((track) => {
        track.stop()
        this.detachTrack(track)
      })
    }
  }

  private currentStreamKind(): StreamKind {
    if (!this.state.live) return 'none'
    const screen = !!this.state.localScreen
    const camera = !!this.state.localCamera?.getVideoTracks().length && this.state.cameraOn
    return screen && camera ? 'screen+camera' : screen ? 'screen' : camera ? 'camera' : 'none'
  }

  private publishStreamKind() {
    return this.patchSelf({ streamKind: this.currentStreamKind() })
  }

  private async patchSelf(update: { muted?: boolean; streamKind?: StreamKind }) {
    if (!this.secret) return
    try {
      const { self } = await updatePeer(this.matchId, this.secret, update)
      this.set({ self })
    } catch {
      // The next peers snapshot reconciles state; a failed status patch must not interrupt the broadcast.
    }
  }

  /* ---------- Peer connections ---------- */

  private handlePeers({ peers, viewerCount }: PeersSnapshot) {
    const selfId = this.state.self?.peerId
    const self = peers.find((p) => p.peerId === selfId) ?? this.state.self
    const others = peers.filter((p) => p.peerId !== selfId)
    this.set({ peers: others, self, viewerCount })
    this.syncLinks(others)
  }

  private shouldLink(other: PublicPeer) {
    return this.isCompetitor || other.role === 'competitor'
  }

  private syncLinks(others: PublicPeer[]) {
    const wanted = new Set(others.filter((p) => this.shouldLink(p)).map((p) => p.peerId))
    wanted.forEach((id) => {
      if (!this.links.has(id)) this.createLink(id)
    })
    this.links.forEach((_, id) => {
      if (!wanted.has(id)) this.closeLink(id)
    })
  }

  private createLink(peerId: string) {
    const selfId = this.state.self!.peerId
    const pc = new RTCPeerConnection({ iceServers: this.iceServers, bundlePolicy: 'max-bundle' })
    const link: PeerLink = {
      peerId,
      pc,
      polite: selfId < peerId,
      makingOffer: false,
      ignoreOffer: false,
      queue: Promise.resolve(),
      senders: new Map(),
      remoteStreams: new Map(),
      remoteKinds: {},
    }
    this.links.set(peerId, link)

    pc.onnegotiationneeded = async () => {
      try {
        link.makingOffer = true
        await pc.setLocalDescription()
        if (pc.localDescription) this.send(peerId, 'offer', pc.localDescription.toJSON())
      } catch (error) {
        console.error('[live] negotiation failed', error)
      } finally {
        link.makingOffer = false
      }
    }
    pc.onicecandidate = ({ candidate }) => {
      if (candidate) this.send(peerId, 'ice', candidate.toJSON())
    }
    pc.ontrack = ({ track, streams }) => {
      const stream = streams[0] ?? new MediaStream([track])
      link.remoteStreams.set(stream.id, stream)
      stream.onremovetrack = () => {
        if (stream.getTracks().length === 0) link.remoteStreams.delete(stream.id)
        this.updateRemote(link)
      }
      this.updateRemote(link)
    }
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed') pc.restartIce()
      if (pc.connectionState === 'connected') void this.applyEncodings(link)
      this.updateLinkHealth(peerId, { connection: pc.connectionState })
    }

    this.updateLinkHealth(peerId, { connection: pc.connectionState })
    if (this.isCompetitor && this.state.live) this.attachLocal(link)
    return link
  }

  private closeLink(peerId: string) {
    const link = this.links.get(peerId)
    if (!link) return
    link.pc.close()
    this.links.delete(peerId)
    const remotes = { ...this.state.remotes }
    const links = { ...this.state.links }
    delete remotes[peerId]
    delete links[peerId]
    this.set({ remotes, links })
  }

  private attachLocal(link: PeerLink) {
    const meta: StreamMeta = { streams: {} }
    const sources: [MediaStream | undefined, 'screen' | 'camera'][] = [
      [this.state.localScreen, 'screen'],
      [this.state.localCamera, 'camera'],
    ]
    for (const [stream, kind] of sources) {
      if (!stream) continue
      meta.streams[stream.id] = kind
      for (const track of stream.getTracks()) {
        if (!link.senders.has(track)) link.senders.set(track, link.pc.addTrack(track, stream))
      }
    }
    this.send(link.peerId, 'meta', meta)
    void this.applyEncodings(link)
  }

  private detachTrack(track: MediaStreamTrack) {
    this.links.forEach((link) => {
      const sender = link.senders.get(track)
      if (!sender) return
      if (link.pc.signalingState !== 'closed') link.pc.removeTrack(sender)
      link.senders.delete(track)
    })
  }

  private async applyEncodings(link: PeerLink) {
    const q = preset(this.state.quality)
    const screenTracks = new Set(this.state.localScreen?.getVideoTracks())
    for (const [track, sender] of link.senders) {
      if (track.kind !== 'video') continue
      const params = sender.getParameters()
      if (!params.encodings?.length) continue
      params.encodings[0].maxBitrate = (screenTracks.has(track) ? q.screenKbps : q.cameraKbps) * 1000
      params.encodings[0].maxFramerate = screenTracks.has(track) ? q.frameRate : 30
      await sender.setParameters(params).catch(() => {})
    }
  }

  private send(to: string, type: SignalType, payload: unknown) {
    if (!this.secret) return
    sendSignal(this.matchId, this.secret, to, type, payload).catch((error) => {
      console.error(`[live] failed to send ${type}`, error)
    })
  }

  private handleSignal(signal: SignalEnvelope) {
    const link = this.links.get(signal.from) ?? this.createLink(signal.from)
    link.queue = link.queue.then(() => this.processSignal(link, signal)).catch((error) => {
      console.error('[live] failed to apply signal', error)
    })
  }

  private async processSignal(link: PeerLink, { type, payload }: SignalEnvelope) {
    const { pc } = link
    if (type === 'meta') {
      link.remoteKinds = (payload as StreamMeta).streams ?? {}
      this.updateRemote(link)
      return
    }
    if (type === 'ice') {
      try {
        await pc.addIceCandidate(payload as RTCIceCandidateInit)
      } catch (error) {
        if (!link.ignoreOffer) throw error
      }
      return
    }

    const description = payload as RTCSessionDescriptionInit
    const offerCollision = type === 'offer' && (link.makingOffer || pc.signalingState !== 'stable')
    link.ignoreOffer = !link.polite && offerCollision
    if (link.ignoreOffer) return

    await pc.setRemoteDescription(description)
    if (type === 'offer') {
      await pc.setLocalDescription()
      if (pc.localDescription) this.send(link.peerId, 'answer', pc.localDescription.toJSON())
    }
  }

  private updateRemote(link: PeerLink) {
    const feed: RemoteFeed = {}
    for (const [id, stream] of link.remoteStreams) {
      if (!stream.getTracks().length) continue
      const kind = link.remoteKinds[id] ?? (feed.camera ? 'screen' : 'camera')
      feed[kind] = stream
    }
    this.set({ remotes: { ...this.state.remotes, [link.peerId]: feed } })
  }

  private updateLinkHealth(peerId: string, patch: Partial<LinkHealth>) {
    const current = this.state.links[peerId] ?? { connection: 'new' as const, level: 'connecting' as const }
    const next = { ...current, ...patch }
    next.level = healthFrom(next.connection, next.rttMs, next.lossPct)
    this.set({ links: { ...this.state.links, [peerId]: next } })
  }

  private async collectStats() {
    for (const link of this.links.values()) {
      if (link.pc.connectionState !== 'connected') continue
      const report = await link.pc.getStats().catch(() => null)
      if (!report) continue

      let selectedPairId: string | undefined
      let rttMs: number | undefined
      let bytesOut = 0
      let bytesIn = 0
      let lost = 0
      let received = 0
      let remoteFractionLost: number | undefined
      let resolution: string | undefined

      report.forEach((s) => {
        if (s.type === 'transport' && s.selectedCandidatePairId) selectedPairId = s.selectedCandidatePairId
      })
      report.forEach((s) => {
        if (s.type === 'candidate-pair' && (s.id === selectedPairId || (!selectedPairId && s.nominated && s.state === 'succeeded'))) {
          if (typeof s.currentRoundTripTime === 'number') rttMs = Math.round(s.currentRoundTripTime * 1000)
        } else if (s.type === 'outbound-rtp') {
          bytesOut += s.bytesSent ?? 0
        } else if (s.type === 'inbound-rtp') {
          bytesIn += s.bytesReceived ?? 0
          lost += s.packetsLost ?? 0
          received += s.packetsReceived ?? 0
          if (s.kind === 'video' && s.frameHeight) {
            const fps = s.framesPerSecond ? ` · ${Math.round(s.framesPerSecond)}fps` : ''
            const label = `${s.frameHeight}p${fps}`
            if (!resolution || s.frameHeight > Number.parseInt(resolution)) resolution = label
          }
        } else if (s.type === 'remote-inbound-rtp' && typeof s.fractionLost === 'number') {
          remoteFractionLost = Math.max(remoteFractionLost ?? 0, s.fractionLost)
        }
      })

      const now = performance.now()
      const prev = link.prev
      link.prev = { at: now, bytesOut, bytesIn, lost, received }
      if (!prev) {
        this.updateLinkHealth(link.peerId, { rttMs, resolution })
        continue
      }
      const seconds = (now - prev.at) / 1000
      const dLost = lost - prev.lost
      const dReceived = received - prev.received
      const lossPct =
        dLost + dReceived > 0
          ? Math.max(0, (dLost / (dLost + dReceived)) * 100)
          : remoteFractionLost !== undefined
            ? remoteFractionLost * 100
            : 0

      this.updateLinkHealth(link.peerId, {
        rttMs,
        lossPct: Math.round(lossPct * 10) / 10,
        kbpsOut: Math.round(((bytesOut - prev.bytesOut) * 8) / 1000 / seconds),
        kbpsIn: Math.round(((bytesIn - prev.bytesIn) * 8) / 1000 / seconds),
        resolution,
      })
    }
  }
}
