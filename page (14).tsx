import type { Metadata } from 'next'
import { GoLiveStudio } from '@/components/live/go-live-studio'

export const metadata: Metadata = {
  title: 'Go Live',
  description: 'Broadcast your game screen in a vertical 9:16 live studio.',
}

export default function GoLivePage() {
  return <GoLiveStudio />
}
