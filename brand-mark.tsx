import Image from 'next/image'
import { cn } from '@/lib/utils'

type BrandMarkProps = {
  className?: string
  sizes?: string
  priority?: boolean
  decorative?: boolean
}

// The source logo is a 1408x768 banner with the circular badge centered at ~76% of its height.
// object-cover fills the square by height, then scale-[1.32] zooms the badge to the element's edge.
export function BrandMark({ className, sizes = '64px', priority, decorative }: BrandMarkProps) {
  return (
    <span className={cn('brand-mark relative block shrink-0 overflow-hidden rounded-full', className)}>
      <Image
        src="/images/dg-logo.jpg"
        alt={decorative ? '' : 'Dream Galaxy logo'}
        fill
        sizes={sizes}
        priority={priority}
        className="scale-[1.32] object-cover"
      />
    </span>
  )
}
