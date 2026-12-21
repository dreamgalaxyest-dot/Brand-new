import { cn } from '@/lib/utils'

export const AVATAR_IDS = ['nova', 'pulsar', 'quasar', 'comet', 'nebula', 'aurora'] as const

const isImage = (avatar: string) => avatar.startsWith('data:image/')

export function PlayerAvatar({ avatar, tag, className }: { avatar: string; tag: string; className?: string }) {
  if (isImage(avatar)) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- user-uploaded data URL, not optimizable by next/image
      <img src={avatar} alt={`${tag} avatar`} className={cn('shrink-0 object-cover', className)} />
    )
  }
  return (
    <span
      role="img"
      aria-label={`${tag} avatar`}
      className={cn('avatar flex shrink-0 items-center justify-center font-display font-bold text-white', `avatar-${avatar}`, className)}
    >
      <span aria-hidden="true" className="drop-shadow">
        {tag.slice(0, 2).toUpperCase()}
      </span>
    </span>
  )
}
