import { useState } from 'react'
import { Check, Crown, Eye, EyeOff, KeyRound, MoreHorizontal, Shield, ShieldOff, UserMinus, UserRound } from 'lucide-react'
import Avatar from '../ui/Avatar'
import Badge from '../ui/Badge'
import Button from '../ui/Button'
import { cn } from '../ui/cn'
import ConfirmModal from '../ui/ConfirmModal'
import { Dropdown, DropdownItem, DropdownLabel, DropdownSeparator } from '../ui/Dropdown'
import Tooltip from '../ui/Tooltip'
import { backend } from '../../lib/backend'
import type { Participant } from '../../lib/types'
import { ROLE_LABEL } from '../../lib/types'
import { useRoomContext } from './RoomContext'

function VoteStatus({ p }: { p: Participant }) {
  const { snap } = useRoomContext()
  const vote = snap.votes.find((v) => v.participantId === p.id)
  const revealed = snap.round.status === 'revealed'
  if (p.role === 'observer') return <Eye className="h-4 w-4 text-muted" aria-label="Наблюдает" />
  if (revealed) {
    if (!vote || vote.skipped) return <span className="text-[12px] text-muted">—</span>
    return <span className="flex h-7 min-w-7 items-center justify-center rounded-lg bg-surface-2 px-1.5 text-[13px] font-semibold tabular">{vote.value}</span>
  }
  if (vote)
    return (
      <Tooltip content="Проголосовал(а)">
        <span className="animate-pop-in flex h-5 w-5 items-center justify-center rounded-full bg-success text-white">
          <Check className="h-3 w-3" strokeWidth={3} />
        </span>
      </Tooltip>
    )
  if (p.presence === 'offline') return <span className="text-[12px] text-muted">не в сети</span>
  return (
    <Tooltip content="Ещё выбирает">
      <span className="flex gap-0.5" aria-label="Выбирает">
        {[0, 1, 2].map((i) => (
          <span key={i} className="h-1 w-1 animate-pulse rounded-full bg-muted" style={{ animationDelay: `${i * 160}ms` }} />
        ))}
      </span>
    </Tooltip>
  )
}

export default function ParticipantsPanel() {
  const { snap, session, run } = useRoomContext()
  const { me, participants, hostId, room } = snap
  const [confirm, setConfirm] = useState<{ type: 'remove' | 'transfer'; target: Participant } | null>(null)
  const isOwner = me.role === 'owner'
  const canManage = (t: Participant) => t.id !== me.id && t.role !== 'owner' && (isOwner || (me.role === 'moderator' && t.role !== 'moderator'))

  const sorted = [...participants].sort((a, b) => {
    const rank = { owner: 0, moderator: 1, member: 2, observer: 3 }
    return rank[a.role] - rank[b.role] || a.joinedAt - b.joinedAt
  })
  const online = participants.filter((p) => p.presence !== 'offline').length

  return (
    <div className="flex flex-col">
      <p className="px-5 pb-2 text-[12px] text-muted">
        {participants.length} в комнате · <span className="text-success">{online} в сети</span>
      </p>
      <ul className="flex flex-col px-2.5">
        {sorted.map((p) => (
          <li key={p.id} data-participant-row={p.id} className="group flex items-center gap-3 rounded-xl px-2.5 py-2 transition-colors hover:bg-surface-2">
            <Avatar avatar={p.avatar} name={p.name} size={36} presence={p.presence} />
            <div className="min-w-0 flex-1">
              <p className={cn('flex items-center gap-1.5 text-[14px] leading-tight', p.presence === 'offline' ? 'text-muted' : 'text-ink')}>
                <span className="truncate font-medium">{p.name}</span>
                {p.id === me.id && <span className="text-[12px] text-muted">вы</span>}
              </p>
              <div className="mt-1 flex items-center gap-1">
                {p.role !== 'member' && (
                  <Badge tone={p.role === 'owner' ? 'primary' : 'neutral'} className="h-[19px] px-1.5 text-[11px]">
                    {ROLE_LABEL[p.role]}
                  </Badge>
                )}
                {p.id === hostId && p.role !== 'owner' && (
                  <Badge tone="warning" className="h-[19px] px-1.5 text-[11px]">
                    Ведёт
                  </Badge>
                )}
                {p.canReveal && p.role !== 'owner' && room.settings.revealPolicy === 'permitted' && (
                  <Tooltip content="Может открывать карты">
                    <KeyRound className="h-3 w-3 text-muted" />
                  </Tooltip>
                )}
                {p.role === 'member' && p.id !== hostId && !(p.canReveal && room.settings.revealPolicy === 'permitted') && (
                  <span className="text-[12px] text-muted">{p.presence === 'away' ? 'отошёл' : p.presence === 'offline' ? 'не в сети' : 'участник'}</span>
                )}
              </div>
            </div>
            <VoteStatus p={p} />
            {canManage(p) && (
              <Dropdown
                trigger={
                  <Button variant="ghost" size="icon-sm" aria-label={`Действия: ${p.name}`} className="text-muted opacity-60 group-hover:opacity-100 focus-visible:opacity-100">
                    <MoreHorizontal className="h-4 w-4" />
                  </Button>
                }
              >
                <DropdownLabel>{p.name}</DropdownLabel>
                {isOwner &&
                  (p.role === 'moderator' ? (
                    <DropdownItem icon={<ShieldOff />} onSelect={() => run(() => backend.updateParticipant(session, p.id, { role: 'member' }))}>
                      Снять модератора
                    </DropdownItem>
                  ) : (
                    <DropdownItem icon={<Shield />} onSelect={() => run(() => backend.updateParticipant(session, p.id, { role: 'moderator' }), `${p.name} теперь модератор`)}>
                      Сделать модератором
                    </DropdownItem>
                  ))}
                {isOwner && (
                  <DropdownItem
                    icon={p.canReveal ? <EyeOff /> : <KeyRound />}
                    hint={room.settings.revealPolicy === 'owner' ? 'выкл. в настройках' : undefined}
                    onSelect={() => run(() => backend.updateParticipant(session, p.id, { canReveal: !p.canReveal }))}
                  >
                    {p.canReveal ? 'Запретить открывать карты' : 'Разрешить открывать карты'}
                  </DropdownItem>
                )}
                {p.role === 'observer' ? (
                  <DropdownItem icon={<UserRound />} onSelect={() => run(() => backend.updateParticipant(session, p.id, { role: 'member' }))}>
                    Вернуть в голосующие
                  </DropdownItem>
                ) : (
                  <DropdownItem icon={<Eye />} onSelect={() => run(() => backend.updateParticipant(session, p.id, { role: 'observer' }))}>
                    Сделать наблюдателем
                  </DropdownItem>
                )}
                {isOwner && (
                  <DropdownItem icon={<Crown />} onSelect={() => setConfirm({ type: 'transfer', target: p })}>
                    Передать владение
                  </DropdownItem>
                )}
                <DropdownSeparator />
                <DropdownItem danger icon={<UserMinus />} onSelect={() => setConfirm({ type: 'remove', target: p })}>
                  Удалить из комнаты
                </DropdownItem>
              </Dropdown>
            )}
          </li>
        ))}
      </ul>

      <ConfirmModal
        open={confirm?.type === 'remove'}
        onClose={() => setConfirm(null)}
        title="Удалить участника?"
        description={<>{confirm?.target.name} покинет комнату, а голос в текущем раунде будет удалён. История раундов сохранится.</>}
        confirmLabel="Удалить"
        danger
        onConfirm={() => run(() => backend.removeParticipant(session, confirm!.target.id), 'Участник удалён')}
      />
      <ConfirmModal
        open={confirm?.type === 'transfer'}
        onClose={() => setConfirm(null)}
        title="Передать владение?"
        description={<>{confirm?.target.name} станет владельцем комнаты, а вы — модератором. Отменить это сможет только новый владелец.</>}
        confirmLabel="Передать"
        onConfirm={() => run(() => backend.transferOwnership(session, confirm!.target.id), 'Владение передано')}
      />
    </div>
  )
}
