import { useEffect, useState } from 'react'
import { Eye } from 'lucide-react'
import { backend } from '../../lib/backend'
import { DeckCard } from './Cards'
import { useRoomContext } from './RoomContext'

export default function Hand() {
  const { snap, session, deck, run } = useRoomContext()
  const mine = snap.votes.find((v) => v.participantId === snap.me.id)
  const confirmed = mine && !mine.skipped ? (mine.value ?? null) : null
  const [optimistic, setOptimistic] = useState<string | null | undefined>(undefined)
  const selected = optimistic !== undefined ? optimistic : confirmed
  const voting = snap.round.status === 'voting'

  useEffect(() => setOptimistic(undefined), [confirmed, snap.round.id])

  const choose = (value: string) => {
    if (!voting) return
    if (selected === value) {
      setOptimistic(null)
      void run(() => backend.retractVote(session)).then(() => setOptimistic(undefined))
    } else {
      setOptimistic(value)
      void run(() => backend.castVote(session, value)).then(() => setOptimistic(undefined))
    }
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement
      if (e.metaKey || e.ctrlKey || e.altKey || target.closest('input, textarea, select, [contenteditable]')) return
      if (/^[0-9]$/.test(e.key)) {
        const value = deck[e.key === '0' ? 9 : Number(e.key) - 1]
        if (value) choose(value)
      }
    }
    if (snap.me.role === 'observer') return
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  if (snap.me.role === 'observer') {
    return (
      <div className="flex h-[112px] items-center justify-center gap-2 text-[14px] text-muted">
        <Eye className="h-4 w-4" /> Вы наблюдаете за голосованием и не участвуете в оценке
      </div>
    )
  }

  return (
    <div className="scrollbar-thin -mx-1 overflow-x-auto px-1 sm:-mx-2 sm:px-2">
      <div className="flex w-full min-w-max items-end justify-center gap-1.5 pt-5 pb-1 sm:mx-auto sm:w-max sm:gap-2.5" role="group" aria-label="Карты для голосования">
        {deck.map((value) => (
          <DeckCard key={value} value={value} selected={selected === value} onClick={() => choose(value)} disabled={!voting} />
        ))}
      </div>
    </div>
  )
}
