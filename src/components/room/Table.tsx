import { useEffect, useRef, useState } from 'react'
import { Eye, Play, Sparkles } from 'lucide-react'
import Badge from '../ui/Badge'
import Button from '../ui/Button'
import Tentacle from '../brand/Tentacle'
import type { Pt } from '../brand/tentacleShape'
import { backend } from '../../lib/backend'
import { computeStats } from '../../lib/stats'
import { useRoomContext } from './RoomContext'
import Seat from './Seat'

const cornerCurl: Pt[] = [
  [210, 150], [170, 136], [140, 104], [134, 70], [150, 46], [176, 46], [184, 68], [170, 78], [160, 68],
]

function TopicEditor() {
  const { snap, session, run } = useRoomContext()
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(snap.round.topic)
  const inputRef = useRef<HTMLInputElement>(null)
  const editable = snap.permissions.canReveal

  useEffect(() => setDraft(snap.round.topic), [snap.round.topic, snap.round.id])
  useEffect(() => {
    if (editing) inputRef.current?.select()
  }, [editing])

  const save = () => {
    setEditing(false)
    if (draft.trim() !== snap.round.topic) void run(() => backend.setTopic(session, draft))
  }

  if (editing) {
    return (
      <input
        ref={inputRef}
        value={draft}
        maxLength={120}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={save}
        onKeyDown={(e) => {
          if (e.key === 'Enter') save()
          if (e.key === 'Escape') {
            setDraft(snap.round.topic)
            setEditing(false)
          }
        }}
        placeholder="Например, OCT-128 · Экспорт отчётов"
        className="w-full rounded-lg bg-transparent text-center text-[20px] font-semibold tracking-tight outline-none placeholder:font-normal placeholder:text-muted sm:text-[22px]"
      />
    )
  }
  return (
    <button
      type="button"
      disabled={!editable}
      onClick={() => setEditing(true)}
      className="group max-w-full rounded-lg px-2 text-[20px] font-semibold tracking-tight text-balance enabled:hover:bg-surface/60 sm:text-[22px]"
    >
      {snap.round.topic || <span className="font-normal text-muted">{editable ? 'Добавьте задачу для оценки' : 'Задача не указана'}</span>}
    </button>
  )
}

export default function Table() {
  const { snap, session, run, deck } = useRoomContext()
  const { round, participants, votes, me, permissions, hostId } = snap
  const revealed = round.status === 'revealed'
  const voters = participants.filter((p) => p.role !== 'observer')
  const activeVoters = voters.filter((p) => p.presence !== 'offline')
  const voteMap = new Map(votes.map((v) => [v.participantId, v]))
  const votedCount = voters.filter((p) => voteMap.has(p.id)).length
  const progress = activeVoters.length ? Math.min(1, votedCount / activeVoters.length) : 0
  const [busy, setBusy] = useState(false)

  const stats = revealed ? computeStats(votes.map((v) => ({ participantId: v.participantId, value: v.skipped ? null : (v.value ?? null) })), deck) : null
  const topGroup = stats?.groups.reduce<{ value: string; participantIds: string[] } | null>((best, g) => (!best || g.participantIds.length > best.participantIds.length ? g : best), null)

  // Seat the viewer in the middle of the bottom row; everyone else alternates around the table.
  const others = participants.filter((p) => p.id !== me.id)
  const top = others.filter((_, i) => i % 2 === 0)
  const bottom = others.filter((_, i) => i % 2 === 1)
  bottom.splice(Math.floor(bottom.length / 2), 0, participants.find((p) => p.id === me.id) ?? me)
  const ordered = [...top, ...bottom]

  const host = participants.find((p) => p.id === hostId)
  const ownerAway = host && host.role !== 'owner'

  const act = async (fn: () => Promise<void>) => {
    setBusy(true)
    await run(fn)
    setBusy(false)
  }

  const seat = (p: (typeof participants)[number], isTop: boolean) => (
    <Seat
      key={p.id}
      participant={p}
      vote={voteMap.get(p.id)}
      revealed={revealed}
      top={isTop}
      isMe={p.id === me.id}
      isHost={p.id === hostId}
      delay={ordered.indexOf(p) * 70}
      highlight={!!stats?.consensus || (!!topGroup && topGroup.participantIds.length > 1 && topGroup.participantIds.includes(p.id))}
    />
  )

  return (
    <div className="flex flex-col items-center gap-5 px-3 py-5 sm:gap-7 sm:px-8 sm:py-6">
      {top.length > 0 && <div className="flex max-w-3xl flex-wrap items-end justify-center gap-x-1 gap-y-4 sm:gap-x-3 sm:gap-y-5">{top.map((p) => seat(p, true))}</div>}

      <div className="relative w-full max-w-[620px] overflow-hidden rounded-3xl border border-line bg-table px-5 py-6 text-center sm:rounded-[30px] sm:px-10 sm:py-7">
        <svg viewBox="0 0 220 160" className="pointer-events-none absolute -right-6 -bottom-8 h-40 w-56 opacity-50 dark:opacity-30" aria-hidden>
          <Tentacle points={cornerCurl} width={22} fill="var(--lilac)" suckerFill="rgb(255 255 255 / 0.35)" />
        </svg>

        <div className="relative flex flex-col items-center gap-3">
          <div className="flex items-center gap-2 text-[12.5px] text-muted">
            {snap.room.settings.taskTitles && (
              <>
                <span className="font-mono tabular">Раунд {round.number}</span>
                <span className="h-1 w-1 rounded-full bg-line-strong" />
              </>
            )}
            {revealed ? (
              <Badge tone={stats?.consensus ? 'success' : 'primary'} icon={stats?.consensus ? <Sparkles className="h-3 w-3" /> : undefined}>
                {stats?.consensus ? 'Единогласно' : 'Карты открыты'}
              </Badge>
            ) : (
              <Badge tone="neutral">
                <span className="relative mr-0.5 flex h-1.5 w-1.5">
                  <span className="absolute inset-0 animate-ping rounded-full bg-primary/60" />
                  <span className="relative h-1.5 w-1.5 rounded-full bg-primary" />
                </span>
                Идёт голосование
              </Badge>
            )}
          </div>

          {snap.room.settings.taskTitles ? (
            <TopicEditor />
          ) : (
            <h2 className="text-[22px] font-semibold tracking-tight tabular sm:text-[24px]">Раунд {round.number}</h2>
          )}

          {!revealed && (
            <div className="mt-1 w-full max-w-xs">
              <div className="flex items-baseline justify-between text-[12.5px]">
                <span className="text-muted">Проголосовали</span>
                <span className="font-medium tabular">
                  {votedCount} <span className="text-muted">из {activeVoters.length}</span>
                </span>
              </div>
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface-3">
                <div className="h-full rounded-full bg-primary transition-[width] duration-500 ease-out" style={{ width: `${progress * 100}%` }} />
              </div>
            </div>
          )}

          {permissions.canReveal && (
            <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
              {revealed ? (
                <Button variant="primary" icon={<Play className="h-4 w-4" />} loading={busy} onClick={() => act(() => backend.restartRound(session, ''))}>
                  Новый раунд
                </Button>
              ) : (
                <Button variant="primary" icon={<Eye className="h-4 w-4" />} loading={busy} disabled={votedCount === 0} onClick={() => act(() => backend.reveal(session))}>
                  Открыть карты
                </Button>
              )}
            </div>
          )}

          {ownerAway && host && (
            <p className="mt-1 rounded-lg bg-warning-soft px-3 py-1.5 text-[12.5px] text-warning">
              Владелец не в сети · {host.id === me.id ? 'вы временно ведёте комнату' : `${host.name} временно ведёт комнату`}
            </p>
          )}
        </div>
      </div>

      <div className="flex max-w-3xl flex-wrap items-start justify-center gap-x-1 gap-y-4 sm:gap-x-3 sm:gap-y-5">{bottom.map((p) => seat(p, false))}</div>
    </div>
  )
}
