'use client'

import { useEffect, useRef, useState } from 'react'
import { Volume2, VolumeX } from 'lucide-react'

const THEME_SRC = '/audio/dream-galaxy-theme.mp3'
const THEME_VOLUME = 0.4

export function LoginThemePlayer() {
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const [playing, setPlaying] = useState(false)

  useEffect(() => {
    const audio = new Audio(THEME_SRC)
    audio.loop = true
    audio.volume = THEME_VOLUME
    audioRef.current = audio

    const onPlay = () => setPlaying(true)
    const onPause = () => setPlaying(false)
    audio.addEventListener('play', onPlay)
    audio.addEventListener('pause', onPause)

    const stopWaiting = () => {
      document.removeEventListener('pointerdown', startOnGesture)
      document.removeEventListener('keydown', startOnGesture)
    }
    // Browsers block sound until the user interacts, so retry on the first gesture.
    function startOnGesture(event: Event) {
      if (buttonRef.current?.contains(event.target as Node)) return
      stopWaiting()
      audio.play().catch(() => {})
    }

    audio.play().catch(() => {
      document.addEventListener('pointerdown', startOnGesture)
      document.addEventListener('keydown', startOnGesture)
    })

    return () => {
      stopWaiting()
      audio.removeEventListener('play', onPlay)
      audio.removeEventListener('pause', onPause)
      audio.pause()
      audio.removeAttribute('src')
      audio.load()
      audioRef.current = null
    }
  }, [])

  function toggle() {
    const audio = audioRef.current
    if (!audio) return
    if (audio.paused) audio.play().catch(() => {})
    else audio.pause()
  }

  return (
    <button
      ref={buttonRef}
      type="button"
      onClick={toggle}
      aria-pressed={playing}
      aria-label={playing ? 'Mute Dream Galaxy theme' : 'Play Dream Galaxy theme'}
      className="fixed right-4 bottom-4 z-50 flex size-11 items-center justify-center rounded-full border border-border bg-card text-foreground shadow-lg transition-colors hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    >
      {playing ? <Volume2 className="size-5" aria-hidden="true" /> : <VolumeX className="size-5" aria-hidden="true" />}
    </button>
  )
}
