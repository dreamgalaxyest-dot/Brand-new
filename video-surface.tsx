'use client'

import { useCallback } from 'react'
import { cn } from '@/lib/utils'

export function VideoSurface({
  stream,
  muted,
  mirrored,
  label,
  className,
  onAutoplayBlocked,
}: {
  stream?: MediaStream
  muted: boolean
  mirrored?: boolean
  label: string
  className?: string
  onAutoplayBlocked?: () => void
}) {
  const attach = useCallback(
    (el: HTMLVideoElement | null) => {
      if (!el) return
      if (el.srcObject !== (stream ?? null)) el.srcObject = stream ?? null
      el.muted = muted
      if (stream) {
        el.play().catch(() => {
          if (!muted) onAutoplayBlocked?.()
        })
      }
    },
    [stream, muted, onAutoplayBlocked],
  )

  return (
    <video
      ref={attach}
      autoPlay
      playsInline
      muted={muted}
      aria-label={label}
      className={cn('size-full bg-background object-contain', mirrored && '-scale-x-100', className)}
    />
  )
}
