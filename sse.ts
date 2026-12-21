import 'server-only'

type Send = (event: string, data: unknown) => void

/** Closes a little before the serverless limit so EventSource reconnects on its own with a fresh function. */
const MAX_STREAM_MS = 270_000
const PING_MS = 20_000

/**
 * Wraps a Firestore `onSnapshot` listener (or any live source) in a Server-Sent Events response.
 * `setup` receives `send` and returns a cleanup function that is called once when the client goes away.
 */
export function sseResponse(request: Request, setup: (send: Send) => () => void): Response {
  const encoder = new TextEncoder()
  let cleanup: (() => void) | null = null
  let ping: ReturnType<typeof setInterval> | undefined
  let limit: ReturnType<typeof setTimeout> | undefined
  let closed = false

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const close = () => {
        if (closed) return
        closed = true
        clearInterval(ping)
        clearTimeout(limit)
        try {
          cleanup?.()
        } catch (error) {
          console.error('[sse] cleanup failed', error)
        }
        try {
          controller.close()
        } catch {
          // Already closed by the client.
        }
      }
      const write = (chunk: string) => {
        if (closed) return
        try {
          controller.enqueue(encoder.encode(chunk))
        } catch {
          close()
        }
      }
      const send: Send = (event, data) => write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)

      write('retry: 3000\n\n')
      try {
        cleanup = setup(send)
      } catch (error) {
        console.error('[sse] setup failed', error)
        send('error', { message: 'Live updates are unavailable.' })
        close()
        return
      }
      ping = setInterval(() => write(': ping\n\n'), PING_MS)
      limit = setTimeout(close, MAX_STREAM_MS)
      request.signal.addEventListener('abort', close)
    },
    cancel() {
      closed = true
      clearInterval(ping)
      clearTimeout(limit)
      cleanup?.()
    },
  })

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  })
}
