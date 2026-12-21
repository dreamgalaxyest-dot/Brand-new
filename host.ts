import 'server-only'
import { headers } from 'next/headers'

/** Hostname the page is served from, without port. Twitch embeds require it as `parent`. */
export async function getParentHost(): Promise<string> {
  const h = await headers()
  const host = (h.get('x-forwarded-host') ?? h.get('host') ?? 'localhost').split(',')[0].trim()
  return host.replace(/:\d+$/, '').toLowerCase()
}
