import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import EmptyState from '../brand/EmptyState'
import Avatar from '../ui/Avatar'
import { cn } from '../ui/cn'
import { computeStats } from '../../lib/stats'
import type { RoundSummary } from '../../lib/types'
import { useRoomContext } from './RoomContext'

const timeFormat = new Intl.DateTimeFormat('ru-RU', { hour: '2-digit', minute: '2-digit' })
const dateFormat = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short' })

function when(ts: number) {
  const d = new Date(ts)
  const today = new Date().toDateString() === d.toDateString()
  return today ? timeFormat.format(d) : `${dateFormat.format(d)}, ${timeFormat.format(d)}`
}

function HistoryItem({ summary, defaultOpen }: { summary: RoundSummary; defaultOpen: boolean }) {
  const { deck, person, snap } = useRoomContext()
  const [open, setOpen] = useState(defaultOpen)
  const { round, votes } = summary
  const abandoned = round.status === 'abandoned'
  const stats = computeStats(votes, deck)
  const sortedVotes = [...votes].sort((a, b) => (a.value === null ? 1 : b.value === null ? -1 : deck.indexOf(a.value) - deck.indexOf(b.value)))

  return (
    <li className="border-b border-line last:border-b-0">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex w-full items-center gap-3 px-5 py-3.5 text-left transition-colors hover:bg-surface-2/60">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-surface-2 font-mono text-[12.5px] text-muted tabular">#{round.number}</span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[14px] font-medium">{(snap.room.settings.taskTitles && round.topic) || `Раунд ${round.number}`}</span>
          <span className="mt-0.5 block text-[12px] text-muted">
            {when(round.revealedAt ?? round.startedAt)}
            {abandoned ? ' · прерван' : ` · ${stats.voted} гол.`}
          </span>
        </span>
        {!abandoned && stats.average && (
          <span title="Средняя оценка" className="flex h-8 min-w-8 items-center justify-center rounded-lg bg-primary px-2 text-[14px] font-semibold text-white tabular">
            {stats.average}
          </span>
        )}
        <ChevronDown className={cn('h-4 w-4 shrink-0 text-muted transition-transform', open && 'rotate-180')} />
      </button>
      {open && (
        <div className="animate-fade-in px-5 pb-4">
          {abandoned ? (
            <p className="rounded-lg bg-surface-2 px-3 py-2.5 text-[12.5px] text-muted">
              Раунд перезапущен до открытия карт. Голоса ({summary.participation}) остались скрытыми.
            </p>
          ) : (
            <>
              <div className="grid grid-cols-3 gap-2 rounded-xl bg-surface-2 px-3 py-2.5 text-center">
                {[
                  ['Средняя', stats.average],
                  ['Медиана', stats.median],
                  ['Разброс', stats.min ? (stats.min === stats.max ? stats.min : `${stats.min}–${stats.max}`) : null],
                ].map(([label, value]) => (
                  <div key={label}>
                    <p className="text-[11px] text-muted">{label}</p>
                    <p className="text-[15px] font-semibold tabular">{value ?? '—'}</p>
                  </div>
                ))}
              </div>
              <ul className="mt-3 flex flex-col gap-1.5">
                {sortedVotes.map((v) => {
                  const p = person(v.participantId)
                  return (
                    <li key={v.participantId} className="flex items-center gap-2.5">
                      <Avatar avatar={p.avatar} name={p.name} size={22} />
                      <span className="flex-1 truncate text-[13px] text-ink-2">{p.name}</span>
                      <span className="text-[13px] font-semibold tabular">{v.value ?? '—'}</span>
                    </li>
                  )
                })}
              </ul>
            </>
          )}
        </div>
      )}
    </li>
  )
}

export default function HistoryPanel() {
  const { snap } = useRoomContext()
  if (!snap.history.length) {
    return <EmptyState title="История пока пуста" description="Завершённые раунды появятся здесь вместе с оценками и средним значением." />
  }
  return (
    <div>
      <p className="px-5 pb-2 text-[12px] text-muted">
        {snap.history.length} {snap.history.length === 1 ? 'раунд' : snap.history.length % 10 >= 2 && snap.history.length % 10 <= 4 && (snap.history.length % 100 < 10 || snap.history.length % 100 >= 20) ? 'раунда' : 'раундов'} · средняя оценка по каждому
      </p>
      <ul>
        {snap.history.map((h, i) => (
          <HistoryItem key={h.round.id} summary={h} defaultOpen={i === 0} />
        ))}
      </ul>
    </div>
  )
}
