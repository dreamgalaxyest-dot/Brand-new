import 'server-only'
import { psnAdapter } from './psn'
import { steamAdapter } from './steam'
import { xboxAdapter } from './xbox'
import type { Platform, PlatformAdapter } from './types'

export const adapters: Record<Platform, PlatformAdapter> = {
  psn: psnAdapter,
  xbox: xboxAdapter,
  steam: steamAdapter,
}

export function getAdapter(platform: Platform): PlatformAdapter {
  return adapters[platform]
}

export * from './types'
