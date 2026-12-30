import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { cn } from '@/utils/ui'

export type UserAvatarSize = 'sm' | 'md' | 'lg'

export interface UserAvatarProps {
  src?: string | null
  fallbackText: string
  alt?: string
  isPro?: boolean
  size?: UserAvatarSize
  gapClassName?: string
  className?: string
}

const SIZE_CONFIG: Record<
  UserAvatarSize,
  {
    plain: string
    proOuter: string
    gapPadding: string
    fallbackText: string
  }
> = {
  sm: {
    plain: 'h-7 w-7',
    proOuter: 'h-[34px] w-[34px] p-[2px]',
    gapPadding: 'p-[1.5px]',
    fallbackText: 'text-xs font-semibold',
  },
  md: {
    plain: 'h-10 w-10',
    proOuter: 'h-11 w-11 p-[2px]',
    gapPadding: 'p-[2px]',
    fallbackText: 'text-sm font-semibold',
  },
  lg: {
    plain: 'h-14 w-14',
    proOuter: 'h-16 w-16 p-[2.5px]',
    gapPadding: 'p-[2.5px]',
    fallbackText: 'text-lg font-bold',
  },
}

export function UserAvatar({
  src,
  fallbackText,
  alt,
  isPro = false,
  size = 'sm',
  gapClassName = 'bg-white dark:bg-zinc-900',
  className,
}: UserAvatarProps) {
  const config = SIZE_CONFIG[size]
  const validSrc = typeof src === 'string' && /^https?:\/\//i.test(src.trim()) ? src.trim() : undefined

  const avatarElement = (
    <Avatar className={cn(isPro ? 'h-full w-full' : config.plain, !isPro && 'shrink-0', !isPro && className)}>
      {validSrc ? <AvatarImage src={validSrc} alt={alt || fallbackText} /> : null}
      <AvatarFallback className={cn('bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950', config.fallbackText)}>
        {fallbackText}
      </AvatarFallback>
    </Avatar>
  )

  if (!isPro) {
    return avatarElement
  }

  return (
    <span className={cn('kf-pro-avatar-ring', config.proOuter, className)} data-pro-avatar-ring="true">
      <span
        aria-hidden="true"
        className="kf-pro-avatar-ring-gradient kf-pro-avatar-ring-spin dark:opacity-55 pointer-events-none absolute -inset-[1px] z-0 rounded-full opacity-40 blur-[5px] dark:blur-[6px]"
      />
      <span
        aria-hidden="true"
        className="kf-pro-avatar-ring-gradient kf-pro-avatar-ring-spin pointer-events-none absolute inset-0 z-[1] rounded-full"
      />
      <span className={cn('relative z-[2] flex h-full w-full items-center justify-center rounded-full', config.gapPadding, gapClassName)}>
        {avatarElement}
      </span>
    </span>
  )
}
