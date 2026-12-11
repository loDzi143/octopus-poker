import { useState, type CSSProperties } from 'react'
import { Play, RotateCcw, Sparkles } from 'lucide-react'
import Avatar from '../ui/Avatar'
import Badge from '../ui/Badge'
import Button from '../ui/Button'
import { cn } from '../ui/cn'
import { backend } from '../../lib/backend'
import { computeStats } from '../../lib/stats'
import { useRoomContext } from './RoomContext'

/** Centered results after reveal: groups of people per estimate, then revote or next round. */
export default function ResultsBoard() {
  const { snap, session, deck, person, run } = useRoomContext()
  const { round, permissions, me } = snap
  const [busy, setBusy] = useState<'revote' | 'next' | null>(null)
  const votes = snap.votes.map((v) => ({ participantId: v.participantId, value: v.skipped ? null : (v.value ?? null) }))
  const stats = computeStats(votes, deck)
  const voters = snap.participants.filter((p) => p.role !== 'observer')
  const cast = new Set(votes.filter((v) => v.value !== null).map((v) => v.participantId))
  const nonVoters = voters.filter((p) => !cast.has(p.id))
  const maxCount = Math.max(0, ...stats.groups.map((g) => g.participantIds.length))
  const leaders = stats.groups.filter((g) => g.participantIds.length === maxCount)
  const majority = !stats.consensus && leaders.length === 1 && maxCount > 1 ? leaders[0].value : null
  const title = snap.room.settings.taskTitles && round.topic ? round.topic : `Раунд ${round.number}`

  const act = async (kind: 'revote' | 'next') => {
    setBusy(kind)
    await run(() => (kind === 'revote' ? backend.revote(session) : backend.restartRound(session, '')))
    setBusy(null)
  }

  return (
    <div className="animate-rise-in mx-auto flex w-full max-w-4xl flex-col items-center px-4 py-6 sm:px-8 sm:py-8">
      {((snap.room.settings.taskTitles && round.topic) || stats.consensus) && (
        <div className="mb-3 flex flex-wrap items-center justify-center gap-2 text-[12.5px] text-muted">
          {snap.room.settings.taskTitles && round.topic && <span className="font-mono tabular">Раунд {round.number}</span>}
          {stats.consensus && (
            <Badge tone="success" icon={<Sparkles className="h-3 w-3" />}>
              Единогласно
            </Badge>
          )}
        </div>
      )}
      <h2 className="text-center text-[24px] font-semibold tracking-tight text-balance sm:text-[28px]">{title}</h2>

      {stats.voted > 0 ? (
        <>
          <div className="mt-6 flex w-full flex-wrap items-start justify-center gap-3 sm:mt-9">
            {stats.groups.map((g, i) => {
              const count = g.participantIds.length
              const share = Math.round((count / stats.voted) * 100)
              const lead = g.value === majority || stats.consensus
              return (
                <section
                  key={g.value}
                  className={cn(
                    'animate-rise-in flex w-full flex-col rounded-2xl bg-primary-soft p-4 sm:w-[var(--w)]',
                    lead && 'ring-2 ring-primary/60',
                  )}
                  style={{ '--w': `${count > 6 ? 360 : count > 2 ? 290 : 230}px`, animationDelay: `${120 + i * 80}ms` } as CSSProperties}
                  aria-label={`Оценка ${g.value}: ${count}`}
                >
                  <header className="flex items-center gap-3">
                    <div className="[perspective:600px]">
                      <div
                        className={cn(
                          'flex h-[60px] w-[44px] items-center justify-center rounded-[11px] text-[22px] font-semibold tabular shadow-soft [backface-visibility:hidden]',
                          lead ? 'bg-primary text-white' : 'bg-surface text-ink',
                          g.value.length > 2 && 'text-[16px]',
                        )}
                        style={{ animation: `card-flip 0.7s cubic-bezier(.3,1.3,.5,1) ${200 + i * 80}ms both` }}
                      >
                        {g.value}
                      </div>
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-[15px] font-semibold text-primary-ink tabular">
                        {count} {count === 1 ? 'голос' : count < 5 ? 'голоса' : 'голосов'}
                        <span className="ml-1.5 text-[13px] font-normal text-muted">{share}%</span>
                      </p>
                      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface/70">
                        <div className="h-full origin-left rounded-full bg-primary animate-[bar-grow-x_0.7s_cubic-bezier(.2,.8,.2,1)_both]" style={{ width: `${share}%`, animationDelay: `${260 + i * 80}ms` }} />
                      </div>
                      {g.value === majority && <p className="mt-1 text-[11.5px] font-medium text-primary-ink">Большинство</p>}
                    </div>
                  </header>
                  <ul className="mt-3.5 flex flex-wrap gap-1.5">
                    {g.participantIds.map((id) => {
                      const p = person(id)
                      return (
                        <li key={id} className="flex max-w-full items-center gap-1.5 rounded-full bg-surface/80 py-0.5 pr-2.5 pl-0.5">
                          <Avatar avatar={p.avatar} name={p.name} size={22} />
                          <span className={cn('truncate text-[13px]', id === me.id ? 'font-semibold text-ink' : 'text-ink-2')}>{p.name}</span>
                        </li>
                      )
                    })}
                  </ul>
                </section>
              )
            })}
          </div>
        </>
      ) : (
        <p className="mt-8 text-[14px] text-muted">В этом раунде нет оценок.</p>
      )}

      {nonVoters.length > 0 && (
        <p className="mt-4 max-w-xl text-center text-[12.5px] text-muted">Не голосовали: {nonVoters.map((p) => p.name).join(', ')}</p>
      )}

      <div className="mt-7 flex w-full max-w-xl flex-col items-center gap-2.5 border-t border-line pt-6 sm:mt-9 sm:pt-7">
        {permissions.canReveal ? (
          <>
            <Button variant="secondary" size="lg" className="w-full sm:max-w-60" icon={<RotateCcw className="h-4 w-4" />} loading={busy === 'revote'} disabled={busy !== null} onClick={() => act('revote')}>
              Переголосовать
            </Button>
            <Button variant="primary" size="lg" className="w-full sm:max-w-60" icon={<Play className="h-4 w-4" />} loading={busy === 'next'} disabled={busy !== null} onClick={() => act('next')}>
              Новый раунд
            </Button>
          </>
        ) : (
          <p className="text-[13px] text-muted">Следующий раунд или переголосование запустит ведущий</p>
        )}
      </div>
    </div>
  )
}
