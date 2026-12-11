import { resolveAvatar } from '../../lib/avatars'
import type { Presence } from '../../lib/types'
import { cn } from './cn'

const presenceColor: Record<Presence, string> = {
  online: 'bg-success',
  away: 'bg-warning',
  offline: 'bg-line-strong',
}

export default function Avatar({
  avatar,
  name,
  size = 36,
  presence,
  className,
  ring,
}: {
  avatar: string
  name: string
  size?: number
  presence?: Presence
  className?: string
  ring?: boolean
}) {
  const dot = Math.max(8, Math.round(size * 0.26))
  return (
    <span className={cn('relative inline-flex shrink-0', className)} style={{ width: size, height: size }}>
      <img
        src={resolveAvatar(avatar)}
        alt={name}
        draggable={false}
        className={cn(
          'h-full w-full rounded-full object-cover ring-1 ring-black/5 dark:ring-white/10',
          ring && 'ring-2 ring-surface',
          presence === 'offline' && 'opacity-55 grayscale-[35%]',
        )}
      />
      {presence && (
        <span
          aria-label={presence === 'online' ? 'В сети' : presence === 'away' ? 'Отошёл' : 'Не в сети'}
          className={cn('absolute right-0 bottom-0 rounded-full ring-2 ring-surface', presenceColor[presence])}
          style={{ width: dot, height: dot }}
        />
      )}
    </span>
  )
}
