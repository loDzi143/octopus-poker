import { Crown, Eye, Shield } from 'lucide-react'
import Avatar from '../ui/Avatar'
import { cn } from '../ui/cn'
import Tooltip from '../ui/Tooltip'
import type { Participant, VoteView } from '../../lib/types'
import { ROLE_LABEL } from '../../lib/types'
import { SeatCard, type SlotState } from './Cards'

export default function Seat({
  participant: p,
  vote,
  revealed,
  top,
  isMe,
  isHost,
  delay,
  highlight,
}: {
  participant: Participant
  vote?: VoteView
  revealed: boolean
  top?: boolean
  isMe: boolean
  isHost: boolean
  delay: number
  highlight: boolean
}) {
  let state: SlotState = 'empty'
  if (vote) state = revealed ? (vote.skipped ? 'missing' : 'revealed') : 'hidden'
  else if (revealed) state = 'missing'

  const RoleIcon = p.role === 'owner' ? Crown : p.role === 'moderator' ? Shield : p.role === 'observer' ? Eye : null

  return (
    <div data-seat={p.id} className={cn('animate-pop-in flex w-[72px] items-center gap-2 sm:w-[86px] sm:gap-2.5', top ? 'flex-col-reverse' : 'flex-col')}>
      {p.role === 'observer' ? (
        <div className="flex h-[60px] w-[42px] items-center justify-center text-muted">
          <Eye className="h-4 w-4" />
        </div>
      ) : (
        <SeatCard state={state} value={vote?.value} delay={delay} highlight={highlight} />
      )}
      <div className="flex w-full flex-col items-center gap-1.5">
        <div className="relative">
          <Avatar avatar={p.avatar} name={p.name} size={40} presence={p.presence} className={cn(isMe && 'rounded-full ring-2 ring-primary ring-offset-2 ring-offset-bg')} />
          {RoleIcon && (
            <Tooltip content={isHost && p.role !== 'owner' ? 'Временно ведёт комнату' : ROLE_LABEL[p.role]}>
              <span
                className={cn(
                  'absolute -top-1 -left-1.5 flex h-[18px] w-[18px] items-center justify-center rounded-full ring-2 ring-bg',
                  p.role === 'owner' ? 'bg-primary text-white' : 'bg-surface-3 text-ink-2',
                )}
              >
                <RoleIcon className="h-2.5 w-2.5" strokeWidth={2.6} />
              </span>
            </Tooltip>
          )}
          {isHost && p.role !== 'owner' && <span className="absolute -top-1 -left-1.5 h-[18px] w-[18px] animate-ping rounded-full bg-primary/30" />}
        </div>
        <span className={cn('w-full truncate text-center text-[12.5px] leading-tight', isMe ? 'font-semibold text-ink' : 'text-ink-2', p.presence === 'offline' && 'text-muted')}>
          {p.name}
        </span>
      </div>
    </div>
  )
}
