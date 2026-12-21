'use client'

import { useEffect, useRef, useState } from 'react'

export function StreamPlayer({ url }: { url: string }) {
  const hostRef = useRef<HTMLDivElement>(null)
  const [status, setStatus] = useState<'idle' | 'loading' | 'error'>(url ? 'loading' : 'idle')

  useEffect(() => {
    if (!url || !hostRef.current) return
    let destroyed = false
    let player: { destroy: () => void } | null = null

    async function mount() {
      const [{ default: Player }, { default: FlvPlugin }] = await Promise.all([
        import('xgplayer'),
        import('xgplayer-flv'),
        import('xgplayer/dist/index.min.css'),
      ])
      if (destroyed || !hostRef.current) return
      if (!FlvPlugin.isSupported()) return setStatus('error')
      const p = new Player({
        el: hostRef.current,
        url,
        isLive: true,
        autoplay: true,
        autoplayMuted: true,
        playsinline: true,
        controls: false,
        width: '100%',
        height: '100%',
        videoFit: 'cover',
        plugins: [FlvPlugin],
      })
      p.on('error', () => setStatus('error'))
      p.on('playing', () => setStatus('idle'))
      player = p
    }
    mount().catch(() => setStatus('error'))

    return () => {
      destroyed = true
      player?.destroy()
    }
  }, [url])

  return (
    <div className="absolute inset-0 bg-black">
      <div ref={hostRef} className="absolute inset-0 [&_.xgplayer]:!h-full [&_.xgplayer]:!w-full" />
      {(!url || status === 'error') && (
        <div className="absolute inset-0 flex items-center justify-center px-8 text-center text-sm text-white/60">
          {url
            ? 'Stream unavailable. Check the FLV source URL or try again when the broadcaster is live.'
            : 'No FLV source. Open this page with ?src=https://your-host/live.flv'}
        </div>
      )}
    </div>
  )
}
