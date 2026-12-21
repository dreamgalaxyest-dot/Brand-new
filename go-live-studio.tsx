'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import {
  Camera,
  CameraOff,
  Eye,
  MonitorUp,
  MonitorOff,
  Star,
  Volume2,
  VolumeX,
  Radio,
} from 'lucide-react'
import { ChatFeed } from '@/components/live/stream-hud'

const glass = 'bg-black/40 backdrop-blur-md text-white'

function GalaxyWatermark() {
  return (
    <div
      className="flex size-14 animate-pulse items-center justify-center rounded-full bg-black/50 ring-1 ring-white/30 backdrop-blur-md"
      role="img"
      aria-label="DG Galaxy logo"
    >
      <svg viewBox="0 0 48 48" className="absolute size-14 animate-[spin_14s_linear_infinite]" aria-hidden>
        <ellipse cx="24" cy="24" rx="21" ry="8" fill="none" stroke="currentColor" strokeWidth="1.5" className="text-primary" transform="rotate(-25 24 24)" />
        <ellipse cx="24" cy="24" rx="21" ry="8" fill="none" stroke="white" strokeOpacity="0.5" strokeWidth="1" transform="rotate(35 24 24)" />
        <circle cx="42" cy="17" r="1.8" fill="white" />
        <circle cx="7" cy="31" r="1.4" fill="white" />
      </svg>
      <span className="relative text-sm font-black tracking-tight text-white">DG</span>
    </div>
  )
}

export function GoLiveStudio() {
  const screenRef = useRef<HTMLVideoElement>(null)
  const camRef = useRef<HTMLVideoElement>(null)
  const screenStream = useRef<MediaStream | null>(null)
  const camStream = useRef<MediaStream | null>(null)

  const [sharing, setSharing] = useState(false)
  const [systemAudio, setSystemAudio] = useState(true)
  const [facecam, setFacecam] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [viewers, setViewers] = useState(0)
  const [backed, setBacked] = useState(0)
  const [mine, setMine] = useState<{ id: number; user: string; text: string }[]>([])

  const stopScreen = useCallback(() => {
    screenStream.current?.getTracks().forEach((t) => t.stop())
    screenStream.current = null
    if (screenRef.current) screenRef.current.srcObject = null
    setSharing(false)
  }, [])

  const startScreen = async () => {
    setError(null)
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: 60 },
        audio: systemAudio,
      })
      screenStream.current = stream
      if (screenRef.current) screenRef.current.srcObject = stream
      stream.getVideoTracks()[0]?.addEventListener('ended', stopScreen)
      setSharing(true)
      setViewers(1)
    } catch (e) {
      setError(
        e instanceof DOMException && e.name === 'NotAllowedError'
          ? 'Screen sharing was cancelled or blocked. Open the preview in its own tab if your browser blocks it in frames.'
          : 'Screen sharing is not available in this browser.',
      )
    }
  }

  const toggleCam = async () => {
    if (facecam) {
      camStream.current?.getTracks().forEach((t) => t.stop())
      camStream.current = null
      setFacecam(false)
      return
    }
    try {
      camStream.current = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false })
      setFacecam(true)
    } catch {
      setError('Camera access was denied or no camera was found.')
    }
  }

  useEffect(() => {
    if (facecam && camRef.current) camRef.current.srcObject = camStream.current
  }, [facecam])

  useEffect(() => {
    if (!sharing) return
    const t = setInterval(() => setViewers((v) => Math.max(1, v + Math.floor(Math.random() * 7) - 2)), 1500)
    return () => clearInterval(t)
  }, [sharing])

  useEffect(
    () => () => {
      screenStream.current?.getTracks().forEach((t) => t.stop())
      camStream.current?.getTracks().forEach((t) => t.stop())
    },
    [],
  )

  const backPlayer = () => {
    setBacked((n) => n + 1)
    setMine((m) => [...m.slice(-5), { id: Date.now(), user: 'You', text: 'backed the player for $1' }])
  }

  return (
    <main className="flex min-h-dvh items-center justify-center bg-black">
      <section
        aria-label="Go live studio"
        className="relative aspect-[9/16] h-dvh max-h-dvh w-auto max-w-full overflow-hidden bg-neutral-950 text-white"
      >
        <video ref={screenRef} autoPlay muted playsInline className="absolute inset-0 size-full object-contain" />

        {!sharing && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 px-8 text-center">
            <Radio className="size-10 text-primary" aria-hidden />
            <h1 className="text-balance text-xl font-bold">Go Live with your game</h1>
            <p className="text-pretty text-sm text-white/70">Share your game window or screen to start broadcasting in 9:16.</p>
            <button
              type="button"
              onClick={startScreen}
              className="flex h-12 items-center gap-2 rounded-full bg-primary px-6 text-sm font-bold text-primary-foreground"
            >
              <MonitorUp className="size-5" aria-hidden />
              Share Game Screen
            </button>
            <Link href="/live/nova" className="text-xs text-white/60 underline underline-offset-4">Watch a stream instead</Link>
          </div>
        )}

        <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between p-3">
          <div className="pointer-events-auto flex flex-col gap-2">
            <div className={`flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-bold ${glass}`}>
              <span className={`size-2 rounded-full ${sharing ? 'animate-pulse bg-red-500' : 'bg-white/40'}`} aria-hidden />
              {sharing ? 'LIVE' : 'OFFLINE'}
            </div>
            <div className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold tabular-nums ${glass}`} aria-live="polite">
              <Eye className="size-3.5" aria-hidden />
              {viewers.toLocaleString()} watching
            </div>
          </div>
          <GalaxyWatermark />
        </div>

        {error && (
          <p role="alert" className="absolute inset-x-4 top-20 z-10 rounded-xl bg-red-950/90 px-3 py-2 text-pretty text-center text-xs text-red-100">
            {error}
          </p>
        )}

        {facecam && (
          <video
            ref={camRef}
            autoPlay
            muted
            playsInline
            aria-label="Facecam preview"
            className="absolute right-3 top-24 aspect-square w-24 -scale-x-100 rounded-2xl object-cover ring-2 ring-white/60"
          />
        )}

        <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col gap-3 bg-gradient-to-t from-black/70 to-transparent p-3 pt-16">
          <ChatFeed extra={mine} />
          <div className="pointer-events-auto flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSystemAudio((v) => !v)}
              disabled={sharing}
              aria-pressed={systemAudio}
              aria-label={systemAudio ? 'System audio on' : 'System audio off'}
              className={`flex size-11 shrink-0 items-center justify-center rounded-full disabled:opacity-50 ${glass}`}
            >
              {systemAudio ? <Volume2 className="size-5" /> : <VolumeX className="size-5" />}
            </button>
            <button
              type="button"
              onClick={toggleCam}
              aria-pressed={facecam}
              aria-label={facecam ? 'Turn facecam off' : 'Turn facecam on'}
              className={`flex size-11 shrink-0 items-center justify-center rounded-full ${facecam ? 'bg-primary text-primary-foreground' : glass}`}
            >
              {facecam ? <Camera className="size-5" /> : <CameraOff className="size-5" />}
            </button>
            {sharing && (
              <button
                type="button"
                onClick={stopScreen}
                aria-label="Stop sharing"
                className={`flex size-11 shrink-0 items-center justify-center rounded-full ${glass}`}
              >
                <MonitorOff className="size-5" />
              </button>
            )}
            <button
              type="button"
              onClick={backPlayer}
              className="ml-auto flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-primary px-5 text-sm font-bold text-primary-foreground"
            >
              <Star className="size-4" aria-hidden />
              Back Player ($1)
              {backed > 0 && <span className="rounded-full bg-black/20 px-1.5 text-xs tabular-nums">{backed}</span>}
            </button>
          </div>
        </div>
      </section>
    </main>
  )
}
