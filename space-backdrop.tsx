import { GalaxyCanvas } from '@/components/galaxy-canvas'

export function SpaceBackdrop() {
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-background">
      <GalaxyCanvas />
      <div className="space-vignette absolute inset-0" />
    </div>
  )
}
